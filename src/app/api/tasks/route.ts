import { and, desc, eq, getTableColumns, ilike, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { DateTime } from "luxon";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { db } from "@/db";
import { settings as settingsTable, taskTags, tasks } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { ownsProject, ownsTags } from "@/db/ownership";
import { getTaskDepth, HierarchyError } from "@/lib/hierarchy";
import { readJsonBody } from "@/lib/http";
import { taskCreateSchema, taskListQuerySchema } from "@/lib/validation";

const listQuery = (params: URLSearchParams) => {
  const values = {
    view: params.get("view") ?? "all",
    projectId: params.get("projectId") ?? undefined,
    status: params.get("status") ?? undefined,
    priority: params.get("priority") ?? undefined,
    tagId: params.get("tagId") ?? undefined,
    q: params.get("q") ?? undefined,
    limit: params.get("limit") ?? undefined,
    cursor: params.get("cursor") ?? undefined,
  };
  return taskListQuerySchema.parse(values);
};

export async function GET(request: Request) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  try {
    const query = listQuery(new URL(request.url).searchParams);
    // Parked items only show up in Sunday's parking-lot review.
    const conditions = [eq(tasks.ownerEmail, owner.email), isNull(tasks.parkedAt)];
    if (query.view === "inbox") conditions.push(and(eq(tasks.status, "inbox"), sql`${tasks.parentId} is null`)!);
    if (query.projectId) conditions.push(eq(tasks.projectId, query.projectId));
    if (query.status) conditions.push(eq(tasks.status, query.status));
    if (query.priority) conditions.push(eq(tasks.priority, query.priority));
    if (query.tagId) conditions.push(sql`exists (select 1 from ${taskTags} where ${taskTags.taskId} = ${tasks.id} and ${taskTags.tagId} = ${query.tagId}::uuid)`);
    if (query.q) conditions.push(ilike(tasks.title, `%${query.q}%`));

    if (query.view === "today" || query.view === "upcoming") {
      const [prefs] = await db.select({ timezone: settingsTable.timezone }).from(settingsTable).where(eq(settingsTable.ownerEmail, owner.email)).limit(1);
      const timezone = prefs?.timezone ?? "Asia/Kolkata";
      const today = DateTime.now().setZone(timezone).toISODate()!;
      if (query.view === "today") {
        conditions.push(or(eq(tasks.hardDeadline, today), eq(tasks.softDeadline, today), lt(tasks.hardDeadline, today))!);
      } else {
        conditions.push(or(isNotNull(tasks.hardDeadline), and(isNull(tasks.hardDeadline), isNotNull(tasks.softDeadline)))!);
      }
    }

    if (query.cursor) {
      const [cursorTask] = await db.select({ createdAt: tasks.createdAt, id: tasks.id }).from(tasks).where(and(eq(tasks.id, query.cursor), eq(tasks.ownerEmail, owner.email))).limit(1);
      if (cursorTask) conditions.push(or(lt(tasks.createdAt, cursorTask.createdAt), and(eq(tasks.createdAt, cursorTask.createdAt), lt(tasks.id, cursorTask.id)))!);
    }

    // Open descendants at any depth, so list checkboxes can confirm before leaving subtasks open.
    const openSubtaskCount = sql<number>`(with recursive d as (select c.id, c.status from ${tasks} c where c.parent_id = "tasks"."id" union all select t.id, t.status from ${tasks} t join d on t.parent_id = d.id) select count(*)::int from d where d.status in ('inbox', 'next', 'in_progress', 'waiting'))`;
    const results = await db.select({ ...getTableColumns(tasks), openSubtaskCount }).from(tasks).where(and(...conditions))
      .orderBy(desc(tasks.createdAt), desc(tasks.id)).limit(query.limit + 1);
    const hasMore = results.length > query.limit;
    const items = hasMore ? results.slice(0, query.limit) : results;
    return NextResponse.json({ items, nextCursor: hasMore ? items.at(-1)?.id ?? null : null });
  } catch (error) {
    if (error instanceof ZodError) return NextResponse.json({ error: "Invalid task query.", details: error.issues }, { status: 400 });
    return NextResponse.json({ error: "Could not load tasks." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  try {
    const body = await readJsonBody(request);
    if (!body.ok) return body.response;
    const parsed = taskCreateSchema.safeParse(body.value);
    if (!parsed.success) return NextResponse.json({ error: "Invalid task.", details: parsed.error.issues }, { status: 400 });
    const input = parsed.data;
    const sameKey = and(eq(tasks.idempotencyKey, input.idempotencyKey), eq(tasks.ownerEmail, owner.email));
    const [duplicate] = await db.select().from(tasks).where(sameKey).limit(1);
    if (duplicate) return NextResponse.json({ task: duplicate, duplicate: true });
    if (input.projectId && !await ownsProject(owner.email, input.projectId)) return NextResponse.json({ error: "Project not found." }, { status: 404 });
    if (input.tagIds && !await ownsTags(owner.email, input.tagIds)) return NextResponse.json({ error: "Tag not found." }, { status: 404 });

    let projectId = input.projectId ?? null;
    if (input.parentId) {
      // Only this user's tasks: a parent id from anyone else is "not found".
      const allTasks = await db.select({ id: tasks.id, parentId: tasks.parentId, projectId: tasks.projectId }).from(tasks).where(eq(tasks.ownerEmail, owner.email));
      const parentDepth = getTaskDepth(input.parentId, allTasks);
      if (parentDepth >= 5) return NextResponse.json({ error: "Tasks can be nested up to 5 levels." }, { status: 400 });
      projectId = allTasks.find((task) => task.id === input.parentId)?.projectId ?? null;
    }
    const status = input.status ?? (projectId && (!input.status || input.status === "inbox") ? "next" : "inbox");
    const [created] = await db.insert(tasks).values({
      ownerEmail: owner.email,
      title: input.title,
      description: input.description ?? null,
      projectId,
      parentId: input.parentId ?? null,
      status,
      priority: input.priority ?? "none",
      hardDeadline: input.hardDeadline ?? null,
      softDeadline: input.softDeadline ?? null,
      estimatedMinutes: input.estimatedMinutes ?? null,
      recurrence: input.recurrence ?? null,
      idempotencyKey: input.idempotencyKey,
    }).onConflictDoNothing({ target: tasks.idempotencyKey }).returning();

    if (!created) {
      const [existing] = await db.select().from(tasks).where(sameKey).limit(1);
      if (!existing) return NextResponse.json({ error: "Duplicate request key." }, { status: 409 });
      return NextResponse.json({ task: existing, duplicate: true });
    }
    if (input.tagIds?.length) {
      await db.insert(taskTags).values(input.tagIds.map((tagId) => ({ taskId: created.id, tagId }))).onConflictDoNothing();
    }
    return NextResponse.json({ task: created }, { status: 201 });
  } catch (error) {
    if (error instanceof HierarchyError) return NextResponse.json({ error: error.message }, { status: 400 });
    if (error instanceof ZodError) return NextResponse.json({ error: "Invalid task.", details: error.issues }, { status: 400 });
    return NextResponse.json({ error: "Could not create task." }, { status: 500 });
  }
}
