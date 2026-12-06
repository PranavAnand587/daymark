import { and, asc, count, desc, eq, gte, or, sql } from "drizzle-orm";
import { DateTime } from "luxon";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { db } from "@/db";
import { notes, projects, tasks, timeBlocks } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { readJsonBody } from "@/lib/http";
import { getSettingsRow } from "@/db/settings";
import { ownsProject } from "@/db/ownership";
import { calculateProjectProgress } from "@/lib/progress";
import { projectPatchSchema, uuidSchema } from "@/lib/validation";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid project id." }, { status: 400 });
  try {
    const [project] = await db.select().from(projects).where(and(eq(projects.id, id), eq(projects.ownerEmail, owner.email))).limit(1);
    if (!project) return NextResponse.json({ error: "Project not found." }, { status: 404 });
    const mine = and(eq(tasks.projectId, id), eq(tasks.ownerEmail, owner.email));
    const taskRows = await db.select().from(tasks).where(mine);
    const progress = calculateProjectProgress(taskRows);
    const prefs = await getSettingsRow(owner.email);
    const today = DateTime.now().setZone(prefs.timezone).toISODate()!;
    const open = and(mine, sql`${tasks.status} not in ('done','cancelled')`);
    const upcomingDeadlines = await db.select({ id: tasks.id, title: tasks.title, hardDeadline: tasks.hardDeadline, softDeadline: tasks.softDeadline, status: tasks.status })
      .from(tasks).where(and(open, or(gte(tasks.hardDeadline, today), gte(tasks.softDeadline, today))))
      .orderBy(asc(tasks.hardDeadline), asc(tasks.softDeadline)).limit(5);
    const completed = await db.select({ id: tasks.id, title: tasks.title, completedAt: tasks.completedAt })
      .from(tasks).where(and(mine, eq(tasks.status, "done")))
      .orderBy(desc(tasks.completedAt)).limit(5);
    return NextResponse.json({ project, progress, upcomingDeadlines, completed });
  } catch {
    return NextResponse.json({ error: "Could not load project." }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid project id." }, { status: 400 });
  try {
    const body = await readJsonBody(request);
    if (!body.ok) return body.response;
    const parsed = projectPatchSchema.safeParse(body.value);
    if (!parsed.success) return NextResponse.json({ error: "Invalid project.", details: parsed.error.issues }, { status: 400 });
    const [updated] = await db.update(projects).set({ ...parsed.data, updatedAt: new Date() }).where(and(eq(projects.id, id), eq(projects.ownerEmail, owner.email))).returning();
    if (!updated) return NextResponse.json({ error: "Project not found." }, { status: 404 });
    return NextResponse.json({ project: updated });
  } catch (error) {
    if (error instanceof ZodError) return NextResponse.json({ error: "Invalid project.", details: error.issues }, { status: 400 });
    return NextResponse.json({ error: "Could not update project." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid project id." }, { status: 400 });
  try {
    if (!await ownsProject(owner.email, id)) return NextResponse.json({ error: "Project not found." }, { status: 404 });
    const [taskCount] = await db.select({ value: count() }).from(tasks).where(eq(tasks.projectId, id));
    const [blockCount] = await db.select({ value: count() }).from(timeBlocks).innerJoin(tasks, eq(timeBlocks.taskId, tasks.id)).where(eq(tasks.projectId, id));
    const [noteCount] = await db.select({ value: count() }).from(notes).where(eq(notes.projectId, id));
    const [deleted] = await db.delete(projects).where(and(eq(projects.id, id), eq(projects.ownerEmail, owner.email))).returning({ id: projects.id });
    if (!deleted) return NextResponse.json({ error: "Project not found." }, { status: 404 });
    return NextResponse.json({ deleted: true, counts: { tasks: taskCount.value, timeBlocks: blockCount.value, notes: noteCount.value } });
  } catch {
    return NextResponse.json({ error: "Could not delete project." }, { status: 500 });
  }
}
