import { count, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { DateTime } from "luxon";
import { ZodError } from "zod";
import { db } from "@/db";
import { projects, tasks } from "@/db/schema";
import { getSettingsRow } from "@/db/settings";
import { requireOwner } from "@/lib/auth";
import { readJsonBody } from "@/lib/http";
import { projectColor } from "@/lib/palette";
import { calculateProjectProgress } from "@/lib/progress";
import { projectCreateSchema } from "@/lib/validation";

export async function GET() {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  try {
    const rows = await db.select().from(projects).where(eq(projects.ownerEmail, owner.email)).orderBy(projects.sortOrder, projects.name);
    const taskRows = await db.select({ projectId: tasks.projectId, status: tasks.status, hardDeadline: tasks.hardDeadline }).from(tasks).where(eq(tasks.ownerEmail, owner.email));
    const prefs = await getSettingsRow(owner.email);
    const today = DateTime.now().setZone(prefs.timezone).toISODate()!;
    const grouped = new Map<string, typeof taskRows>();
    for (const task of taskRows) {
      if (!task.projectId) continue;
      grouped.set(task.projectId, [...(grouped.get(task.projectId) ?? []), task]);
    }
    return NextResponse.json({ projects: rows.map((project) => ({
      ...project,
      progress: calculateProjectProgress(grouped.get(project.id) ?? []),
      nextHardDeadline: taskRows.filter((task) => task.projectId === project.id && task.hardDeadline && task.hardDeadline >= today && !["done", "cancelled"].includes(task.status)).map((task) => task.hardDeadline!).sort()[0] ?? null,
    })) });
  } catch {
    return NextResponse.json({ error: "Could not load projects." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  try {
    const body = await readJsonBody(request);
    if (!body.ok) return body.response;
    const parsed = projectCreateSchema.safeParse(body.value);
    if (!parsed.success) return NextResponse.json({ error: "Invalid project.", details: parsed.error.issues }, { status: 400 });
    const [{ total }] = await db.select({ total: count() }).from(projects).where(eq(projects.ownerEmail, owner.email));
    const input = parsed.data;
    const [created] = await db.insert(projects).values({
      ...input,
      ownerEmail: owner.email,
      color: input.color ?? projectColor(Number(total)),
      sortOrder: input.sortOrder ?? Number(total),
    }).returning();
    return NextResponse.json({ project: created, progress: calculateProjectProgress([]) }, { status: 201 });
  } catch (error) {
    if (error instanceof ZodError) return NextResponse.json({ error: "Invalid project.", details: error.issues }, { status: 400 });
    return NextResponse.json({ error: "Could not create project." }, { status: 500 });
  }
}
