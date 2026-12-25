import { and, asc, eq, isNotNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { tasks } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { dayOf, isSunday } from "@/lib/blocks";
import { AppError, errorResponse, parseBody } from "@/lib/http";
import { parkSchema } from "@/lib/validation";

/** Any day but Sunday, only the number is sent. */
export async function GET() {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  try {
    const today = dayOf(new Date());
    const open = isSunday(today);
    const rows = await db.select({ id: tasks.id, text: tasks.title, savedAt: tasks.parkedAt, keptOn: tasks.parkedKeptOn }).from(tasks)
      .where(and(eq(tasks.ownerEmail, owner.email), isNotNull(tasks.parkedAt))).orderBy(asc(tasks.parkedAt));
    return NextResponse.json({ count: rows.length, open, items: open ? rows.filter((row) => row.keptOn !== today).map(({ id, text, savedAt }) => ({ id, text, savedAt })) : [] });
  } catch (error) {
    return errorResponse(error, "Could not load the parking lot.");
  }
}

export async function POST(request: Request) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  try {
    const { text, idempotencyKey } = await parseBody(request, parkSchema, "Type something to save.");
    const [created] = await db.insert(tasks).values({ ownerEmail: owner.email, title: text, parkedAt: new Date(), idempotencyKey }).onConflictDoNothing({ target: tasks.idempotencyKey }).returning({ id: tasks.id });
    if (created) return NextResponse.json({ id: created.id }, { status: 201 });
    const [existing] = await db.select({ id: tasks.id }).from(tasks).where(and(eq(tasks.ownerEmail, owner.email), eq(tasks.idempotencyKey, idempotencyKey)));
    if (!existing) throw new AppError("Duplicate request key.");
    return NextResponse.json({ id: existing.id });
  } catch (error) {
    return errorResponse(error, "Could not save that.");
  }
}
