import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { notes } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { readJsonBody } from "@/lib/http";
import { notePatchSchema, uuidSchema } from "@/lib/validation";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid note id." }, { status: 400 });
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = notePatchSchema.safeParse(body.value);
  if (!parsed.success) return NextResponse.json({ error: "Invalid note.", details: parsed.error.issues }, { status: 400 });
  try {
    const [note] = await db.update(notes).set({ ...parsed.data, updatedAt: new Date() }).where(and(eq(notes.id, id), eq(notes.ownerEmail, owner.email))).returning();
    if (!note) return NextResponse.json({ error: "Note not found." }, { status: 404 });
    return NextResponse.json({ note });
  } catch {
    return NextResponse.json({ error: "Could not save note." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid note id." }, { status: 400 });
  try {
    const [deleted] = await db.delete(notes).where(and(eq(notes.id, id), eq(notes.ownerEmail, owner.email))).returning({ id: notes.id });
    if (!deleted) return NextResponse.json({ error: "Note not found." }, { status: 404 });
    return NextResponse.json({ deleted: true });
  } catch {
    return NextResponse.json({ error: "Could not delete note." }, { status: 500 });
  }
}
