import { and, count, eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { db } from "@/db";
import { notes, taskTags, tasks, timeBlocks } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { getSettingsRow } from "@/db/settings";
import { spawnNextOccurrence } from "@/db/recurrence";
import { ownsProject, ownsTags } from "@/db/ownership";
import { assertCanSetParent, getDescendantIds, HierarchyError, moveTaskToParent } from "@/lib/hierarchy";
import { readJsonBody } from "@/lib/http";
import { taskPatchRequestSchema, uuidSchema } from "@/lib/validation";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid task id." }, { status: 400 });
  try {
    const [task] = await db.select().from(tasks).where(and(eq(tasks.id, id), eq(tasks.ownerEmail, owner.email))).limit(1);
    if (!task) return NextResponse.json({ error: "Task not found." }, { status: 404 });
    const assignedTags = await db.select({ id: taskTags.tagId }).from(taskTags).where(eq(taskTags.taskId, id));
    const all = await db.select({ id: tasks.id, parentId: tasks.parentId, projectId: tasks.projectId }).from(tasks).where(eq(tasks.ownerEmail, owner.email));
    const descendantIds = getDescendantIds(id, all);
    const treeIds = [id, ...descendantIds];
    const [openSubtaskCount] = await db.select({ value: count() }).from(tasks).where(and(inArray(tasks.id, descendantIds), inArray(tasks.status, ["inbox", "next", "in_progress", "waiting"])));
    const [blockCount] = await db.select({ value: count() }).from(timeBlocks).where(inArray(timeBlocks.taskId, treeIds));
    const [noteCount] = await db.select({ value: count() }).from(notes).where(inArray(notes.taskId, treeIds));
    return NextResponse.json({
      task: { ...task, tagIds: assignedTags.map((tag) => tag.id) },
      counts: { subtasks: descendantIds.length, openSubtasks: openSubtaskCount.value, timeBlocks: blockCount.value, notes: noteCount.value },
    });
  } catch {
    return NextResponse.json({ error: "Could not load task." }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid task id." }, { status: 400 });
  try {
    const body = await readJsonBody(request);
    if (!body.ok) return body.response;
    const parsed = taskPatchRequestSchema.safeParse(body.value);
    if (!parsed.success) return NextResponse.json({ error: "Invalid task.", details: parsed.error.issues }, { status: 400 });
    const { tagIds, moveSubtasksWithProject = true, ...changes } = parsed.data;
    const [existing] = await db.select().from(tasks).where(and(eq(tasks.id, id), eq(tasks.ownerEmail, owner.email))).limit(1);
    if (!existing) return NextResponse.json({ error: "Task not found." }, { status: 404 });
    if (changes.projectId && !await ownsProject(owner.email, changes.projectId)) return NextResponse.json({ error: "Project not found." }, { status: 404 });
    if (tagIds && !await ownsTags(owner.email, tagIds)) return NextResponse.json({ error: "Tag not found." }, { status: 404 });

    const changesParent = Object.hasOwn(changes, "parentId");
    const changesProject = Object.hasOwn(changes, "projectId");
    const needsHierarchy = changesParent || changesProject;
    const allTasks = needsHierarchy
      ? await db.select({ id: tasks.id, parentId: tasks.parentId, projectId: tasks.projectId }).from(tasks).where(eq(tasks.ownerEmail, owner.email))
      : [];
    let nextProjectId = changesProject ? changes.projectId ?? null : existing.projectId;
    if (changesParent) {
      assertCanSetParent(id, changes.parentId ?? null, allTasks);
      if (changes.parentId) {
        const moved = moveTaskToParent({ ...existing }, changes.parentId, allTasks);
        nextProjectId = moved.projectId;
      }
      changes.projectId = nextProjectId;
    }
    if (changesProject && !changesParent && existing.projectId === null && nextProjectId) {
      // Assigning a project moves an inbox task into the next list below.
    }

    const nextStatus = changes.status ?? (nextProjectId && existing.status === "inbox" ? "next" : existing.status);
    const completedAt = changes.status === "done" ? existing.completedAt ?? new Date()
      : changes.status ? null : existing.completedAt;
    const descendantIds = needsHierarchy ? getDescendantIds(id, allTasks) : [];
    const projectChanged = nextProjectId !== existing.projectId;
    const repeats = changes.status === "done" && existing.status !== "done" && (changes.recurrence ?? existing.recurrence);
    const timezone = repeats ? (await getSettingsRow(owner.email)).timezone : null;

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx.update(tasks).set({
        ...changes,
        status: nextStatus,
        completedAt,
        updatedAt: new Date(),
      }).where(and(eq(tasks.id, id), eq(tasks.ownerEmail, owner.email))).returning();
      if (tagIds) {
        await tx.delete(taskTags).where(eq(taskTags.taskId, id));
        if (tagIds.length) await tx.insert(taskTags).values(tagIds.map((tagId) => ({ taskId: id, tagId }))).onConflictDoNothing();
      }
      if (projectChanged && moveSubtasksWithProject && descendantIds.length) {
        await tx.update(tasks).set({ projectId: nextProjectId, updatedAt: new Date() }).where(inArray(tasks.id, descendantIds));
      }
      if (timezone && row) await spawnNextOccurrence(tx, row, timezone);
      return row;
    });
    return NextResponse.json({ task: updated, deadlineWarning: Boolean(updated?.hardDeadline && updated.softDeadline && updated.softDeadline > updated.hardDeadline) });
  } catch (error) {
    if (error instanceof HierarchyError) return NextResponse.json({ error: error.message }, { status: 400 });
    if (error instanceof ZodError) return NextResponse.json({ error: "Invalid task.", details: error.issues }, { status: 400 });
    return NextResponse.json({ error: "Could not update task." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid task id." }, { status: 400 });
  try {
    const allTasks = await db.select({ id: tasks.id, parentId: tasks.parentId, projectId: tasks.projectId }).from(tasks).where(eq(tasks.ownerEmail, owner.email));
    if (!allTasks.some((task) => task.id === id)) return NextResponse.json({ error: "Task not found." }, { status: 404 });
    const descendants = getDescendantIds(id, allTasks);
    const ids = [id, ...descendants];
    const [blocks] = await db.select({ value: count() }).from(timeBlocks).where(inArray(timeBlocks.taskId, ids));
    const [taskNotes] = await db.select({ value: count() }).from(notes).where(inArray(notes.taskId, ids));
    const [deleted] = await db.delete(tasks).where(and(eq(tasks.id, id), eq(tasks.ownerEmail, owner.email))).returning({ id: tasks.id });
    if (!deleted) return NextResponse.json({ error: "Task not found." }, { status: 404 });
    return NextResponse.json({ deleted: true, counts: { subtasks: descendants.length, timeBlocks: blocks.value, notes: taskNotes.value } });
  } catch {
    return NextResponse.json({ error: "Could not delete task." }, { status: 500 });
  }
}
