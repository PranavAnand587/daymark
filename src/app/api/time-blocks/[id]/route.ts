import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { timeBlocks } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { readJsonBody } from "@/lib/http";
import { timeBlockPatchSchema, uuidSchema } from "@/lib/validation";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid time-block id." }, { status: 400 });
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = timeBlockPatchSchema.safeParse(body.value);
  if (!parsed.success) return NextResponse.json({ error: "Invalid time block.", details: parsed.error.issues }, { status: 400 });
  try {
    const [existing] = await db.select().from(timeBlocks).where(eq(timeBlocks.id, id)).limit(1);
    if (!existing) return NextResponse.json({ error: "Time block not found." }, { status: 404 });
    const changes = parsed.data;
    const startAt = changes.startAt ? new Date(changes.startAt) : existing.startAt;
    const endAt = changes.endAt ? new Date(changes.endAt) : existing.endAt;
    if (endAt <= startAt) return NextResponse.json({ error: "End time must be after start time." }, { status: 400 });
    const [updated] = await db.update(timeBlocks).set({
      ...changes,
      startAt,
      endAt,
      updatedAt: new Date(),
    }).where(eq(timeBlocks.id, id)).returning();
    return NextResponse.json({ timeBlock: updated });
  } catch {
    return NextResponse.json({ error: "Could not update time block." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid time-block id." }, { status: 400 });
  try {
    const [deleted] = await db.delete(timeBlocks).where(eq(timeBlocks.id, id)).returning({ id: timeBlocks.id });
    if (!deleted) return NextResponse.json({ error: "Time block not found." }, { status: 404 });
    return NextResponse.json({ deleted: true });
  } catch {
    return NextResponse.json({ error: "Could not delete time block." }, { status: 500 });
  }
}
