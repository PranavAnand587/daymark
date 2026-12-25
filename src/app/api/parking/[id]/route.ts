import { and, eq, isNotNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { tasks } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { dayOf, isSunday } from "@/lib/blocks";
import { AppError, errorResponse, parseBody } from "@/lib/http";
import { parkedActionSchema, uuidSchema } from "@/lib/validation";

type RouteContext = { params: Promise<{ id: string }> };
const parked = (ownerEmail: string, id: string) => and(eq(tasks.id, id), eq(tasks.ownerEmail, ownerEmail), isNotNull(tasks.parkedAt));

function requireSunday() {
  const today = dayOf(new Date());
  if (!isSunday(today)) throw new AppError("The parking lot opens on Sunday.");
  return today;
}

export async function PATCH(request: Request, context: RouteContext) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid item id." }, { status: 400 });
  try {
    const { action } = await parseBody(request, parkedActionSchema, "Choose keep or task.");
    const today = requireSunday();
    const [updated] = await db.update(tasks).set({ ...(action === "keep" ? { parkedKeptOn: today } : { parkedAt: null, parkedKeptOn: null }), updatedAt: new Date() }).where(parked(owner.email, id)).returning({ id: tasks.id });
    if (!updated) throw new AppError("Item not found.", 404);
    return NextResponse.json({ id });
  } catch (error) {
    return errorResponse(error, "Could not update that item.");
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid item id." }, { status: 400 });
  try {
    requireSunday();
    const [deleted] = await db.delete(tasks).where(parked(owner.email, id)).returning({ id: tasks.id });
    if (!deleted) throw new AppError("Item not found.", 404);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return errorResponse(error, "Could not delete that item.");
  }
}
