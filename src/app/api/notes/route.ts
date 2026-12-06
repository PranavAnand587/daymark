import { and, desc, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { notes } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { ownsProject, ownsTask } from "@/db/ownership";
import { readJsonBody } from "@/lib/http";
import { noteCreateSchema, uuidSchema } from "@/lib/validation";

export async function GET(request: Request) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const params = new URL(request.url).searchParams;
  const projectId = params.get("projectId");
  const taskId = params.get("taskId");
  const general = params.get("general");
  if (projectId && !uuidSchema.safeParse(projectId).success || taskId && !uuidSchema.safeParse(taskId).success || general && general !== "true" && general !== "false") {
    return NextResponse.json({ error: "Invalid note query." }, { status: 400 });
  }
  const where = projectId ? eq(notes.projectId, projectId)
    : taskId ? eq(notes.taskId, taskId)
      : general === "true" ? and(isNull(notes.projectId), isNull(notes.taskId)) : undefined;
  try {
    const items = await db.select().from(notes).where(and(eq(notes.ownerEmail, owner.email), where)).orderBy(desc(notes.updatedAt));
    return NextResponse.json({ notes: items });
  } catch {
    return NextResponse.json({ error: "Could not load notes." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = noteCreateSchema.safeParse(body.value);
  if (!parsed.success) return NextResponse.json({ error: "Invalid note.", details: parsed.error.issues }, { status: 400 });
  try {
    const input = parsed.data;
    const sameKey = and(eq(notes.idempotencyKey, input.idempotencyKey), eq(notes.ownerEmail, owner.email));
    const [existing] = await db.select().from(notes).where(sameKey).limit(1);
    if (existing) return NextResponse.json({ note: existing, duplicate: true });
    if (input.projectId && !await ownsProject(owner.email, input.projectId)) return NextResponse.json({ error: "Project not found." }, { status: 404 });
    if (input.taskId && !await ownsTask(owner.email, input.taskId)) return NextResponse.json({ error: "Task not found." }, { status: 404 });
    const [created] = await db.insert(notes).values({
      ownerEmail: owner.email,
      title: input.title,
      content: input.content,
      projectId: input.projectId ?? null,
      taskId: input.taskId ?? null,
      idempotencyKey: input.idempotencyKey,
    }).onConflictDoNothing({ target: notes.idempotencyKey }).returning();
    if (!created) {
      const [duplicate] = await db.select().from(notes).where(sameKey).limit(1);
      if (!duplicate) return NextResponse.json({ error: "Duplicate request key." }, { status: 409 });
      return NextResponse.json({ note: duplicate, duplicate: true });
    }
    return NextResponse.json({ note: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Could not create note." }, { status: 500 });
  }
}
