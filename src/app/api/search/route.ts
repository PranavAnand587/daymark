import { desc, ilike, or } from "drizzle-orm";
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
      db.select({ id: tasks.id, title: tasks.title, status: tasks.status, projectId: tasks.projectId }).from(tasks).where(ilike(tasks.title, pattern)).orderBy(desc(tasks.updatedAt)).limit(8),
      db.select({ id: projects.id, name: projects.name, color: projects.color, status: projects.status }).from(projects).where(ilike(projects.name, pattern)).orderBy(desc(projects.updatedAt)).limit(8),
      db.select({ id: notes.id, title: notes.title, projectId: notes.projectId, taskId: notes.taskId }).from(notes).where(or(ilike(notes.title, pattern), ilike(notes.content, pattern))).orderBy(desc(notes.updatedAt)).limit(8),
      db.select({ id: tags.id, name: tags.name, color: tags.color }).from(tags).where(ilike(tags.name, pattern)).orderBy(desc(tags.updatedAt)).limit(8),
    ]);
    return NextResponse.json({ tasks: taskResults, projects: projectResults, notes: noteResults, tags: tagResults });
  } catch {
    return NextResponse.json({ error: "Could not search." }, { status: 500 });
  }
}
