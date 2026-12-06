import { and, eq, gt, lt } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { projects, tasks, timeBlocks } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { ownsTask } from "@/db/ownership";
import { readJsonBody } from "@/lib/http";
import { timeBlockCreateSchema, timeBlockListQuerySchema } from "@/lib/validation";

export async function GET(request: Request) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const params = new URL(request.url).searchParams;
  const parsed = timeBlockListQuerySchema.safeParse({ start: params.get("start"), end: params.get("end"), taskId: params.get("taskId") ?? undefined });
  if (!parsed.success) return NextResponse.json({ error: "Invalid time-block range.", details: parsed.error.issues }, { status: 400 });
  try {
    const { start, end, taskId } = parsed.data;
    const where = and(eq(timeBlocks.ownerEmail, owner.email), lt(timeBlocks.startAt, new Date(end)), gt(timeBlocks.endAt, new Date(start)), taskId ? eq(timeBlocks.taskId, taskId) : undefined);
    const blocks = await db.select({
      id: timeBlocks.id,
      taskId: timeBlocks.taskId,
      title: timeBlocks.title,
      startAt: timeBlocks.startAt,
      endAt: timeBlocks.endAt,
      status: timeBlocks.status,
      googleEventId: timeBlocks.googleEventId,
      idempotencyKey: timeBlocks.idempotencyKey,
      createdAt: timeBlocks.createdAt,
      updatedAt: timeBlocks.updatedAt,
      projectColor: projects.color,
    }).from(timeBlocks)
      .leftJoin(tasks, eq(timeBlocks.taskId, tasks.id))
      .leftJoin(projects, eq(tasks.projectId, projects.id))
      .where(where).orderBy(timeBlocks.startAt);
    return NextResponse.json({ timeBlocks: blocks });
  } catch {
    return NextResponse.json({ error: "Could not load time blocks." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = timeBlockCreateSchema.safeParse(body.value);
  if (!parsed.success) return NextResponse.json({ error: "Invalid time block.", details: parsed.error.issues }, { status: 400 });
  try {
    const input = parsed.data;
    const sameKey = and(eq(timeBlocks.idempotencyKey, input.idempotencyKey), eq(timeBlocks.ownerEmail, owner.email));
    const [duplicate] = await db.select().from(timeBlocks).where(sameKey).limit(1);
    if (duplicate) return NextResponse.json({ timeBlock: duplicate, duplicate: true });
    if (input.taskId) {
      if (!await ownsTask(owner.email, input.taskId)) return NextResponse.json({ error: "Task not found." }, { status: 404 });
    }
    const [created] = await db.insert(timeBlocks).values({
      ownerEmail: owner.email,
      taskId: input.taskId ?? null,
      title: input.title,
      startAt: new Date(input.startAt),
      endAt: new Date(input.endAt),
      idempotencyKey: input.idempotencyKey,
    }).onConflictDoNothing({ target: timeBlocks.idempotencyKey }).returning();
    if (!created) {
      const [existing] = await db.select().from(timeBlocks).where(sameKey).limit(1);
      if (!existing) return NextResponse.json({ error: "Duplicate request key." }, { status: 409 });
      return NextResponse.json({ timeBlock: existing, duplicate: true });
    }
    return NextResponse.json({ timeBlock: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Could not create time block." }, { status: 500 });
  }
}
