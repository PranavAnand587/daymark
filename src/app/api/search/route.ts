import { and, desc, eq, ilike, isNull, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { notes, projects, tags, tasks } from "@/db/schema";
import { requireOwner } from "@/lib/auth";

const querySchema = z.string().trim().min(1).max(200);

export async function GET(request: Request) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const parsed = querySchema.safeParse(new URL(request.url).searchParams.get("q"));
  if (!parsed.success) return NextResponse.json({ error: "Enter a search query.", details: parsed.error.issues }, { status: 400 });
  const pattern = `%${parsed.data}%`;
  try {
    const [taskResults, projectResults, noteResults, tagResults] = await Promise.all([
      db.select({ id: tasks.id, title: tasks.title, status: tasks.status, projectId: tasks.projectId }).from(tasks).where(and(eq(tasks.ownerEmail, owner.email), ilike(tasks.title, pattern), isNull(tasks.parkedAt))).orderBy(desc(tasks.updatedAt)).limit(8),
      db.select({ id: projects.id, name: projects.name, color: projects.color, status: projects.status }).from(projects).where(and(eq(projects.ownerEmail, owner.email), ilike(projects.name, pattern))).orderBy(desc(projects.updatedAt)).limit(8),
      db.select({ id: notes.id, title: notes.title, projectId: notes.projectId, taskId: notes.taskId }).from(notes).where(and(eq(notes.ownerEmail, owner.email), or(ilike(notes.title, pattern), ilike(notes.content, pattern)))).orderBy(desc(notes.updatedAt)).limit(8),
      db.select({ id: tags.id, name: tags.name, color: tags.color }).from(tags).where(and(eq(tags.ownerEmail, owner.email), ilike(tags.name, pattern))).orderBy(desc(tags.updatedAt)).limit(8),
    ]);
    return NextResponse.json({ tasks: taskResults, projects: projectResults, notes: noteResults, tags: tagResults });
  } catch {
    return NextResponse.json({ error: "Could not search." }, { status: 500 });
  }
}
