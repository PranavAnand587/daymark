import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { db } from "@/db";
import { tags } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { tagPatchSchema, uuidSchema } from "@/lib/validation";
import { readJsonBody } from "@/lib/http";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid tag id." }, { status: 400 });
  try {
    const body = await readJsonBody(request);
    if (!body.ok) return body.response;
    const parsed = tagPatchSchema.safeParse(body.value);
    if (!parsed.success) return NextResponse.json({ error: "Invalid tag.", details: parsed.error.issues }, { status: 400 });
    const [updated] = await db.update(tags).set({ ...parsed.data, updatedAt: new Date() }).where(and(eq(tags.id, id), eq(tags.ownerEmail, owner.email))).returning();
    if (!updated) return NextResponse.json({ error: "Tag not found." }, { status: 404 });
    return NextResponse.json({ tag: updated });
  } catch (error) {
    if (error instanceof ZodError) return NextResponse.json({ error: "Invalid tag.", details: error.issues }, { status: 400 });
    return NextResponse.json({ error: "Could not update tag." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid tag id." }, { status: 400 });
  try {
    const [deleted] = await db.delete(tags).where(and(eq(tags.id, id), eq(tags.ownerEmail, owner.email))).returning({ id: tags.id });
    if (!deleted) return NextResponse.json({ error: "Tag not found." }, { status: 404 });
    return NextResponse.json({ deleted: true });
  } catch {
    return NextResponse.json({ error: "Could not delete tag." }, { status: 500 });
  }
}
