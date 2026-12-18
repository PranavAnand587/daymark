import { and, eq, inArray } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { tasks } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { getDescendantIds } from "@/lib/hierarchy";
import { readJsonBody } from "@/lib/http";
import { taskCompleteSchema, uuidSchema } from "@/lib/validation";
import { getSettingsRow } from "@/db/settings";
import { spawnNextOccurrence } from "@/db/recurrence";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid task id." }, { status: 400 });
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = taskCompleteSchema.safeParse(body.value);
  if (!parsed.success) return NextResponse.json({ error: "Invalid completion request.", details: parsed.error.issues }, { status: 400 });
  const [task] = await db.select().from(tasks).where(and(eq(tasks.id, id), eq(tasks.ownerEmail, owner.email))).limit(1);
  if (!task) return NextResponse.json({ error: "Task not found." }, { status: 404 });
  const all = await db.select({ id: tasks.id, parentId: tasks.parentId, projectId: tasks.projectId }).from(tasks).where(eq(tasks.ownerEmail, owner.email));
  const descendants = getDescendantIds(id, all);
  const openRows = descendants.length
    ? await db.select({ id: tasks.id }).from(tasks).where(and(inArray(tasks.id, descendants), inArray(tasks.status, ["inbox", "next", "in_progress", "waiting"])))
    : [];
  const now = new Date();
  const timezone = task.recurrence && task.status !== "done" ? (await getSettingsRow(owner.email)).timezone : null;
  const next = await db.transaction(async (tx) => {
    await tx.update(tasks).set({ status: "done", completedAt: now, updatedAt: now }).where(and(eq(tasks.id, id), eq(tasks.ownerEmail, owner.email)));
    if (parsed.data.completeSubtasks && openRows.length) {
      await tx.update(tasks).set({ status: "done", completedAt: now, updatedAt: now })
        .where(inArray(tasks.id, openRows.map((row) => row.id)));
    }
    return timezone ? spawnNextOccurrence(tx, task, timezone) : null;
  });
  return NextResponse.json({ completed: true, nextTaskId: next?.id ?? null, openSubtaskCount: openRows.length, completedSubtasks: parsed.data.completeSubtasks ? openRows.length : 0 });
}
