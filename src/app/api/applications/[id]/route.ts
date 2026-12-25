import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { jobApplications } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { dayOf } from "@/lib/blocks";
import { AppError, errorResponse, parseBody } from "@/lib/http";
import { applicationPatchSchema, uuidSchema } from "@/lib/validation";

type RouteContext = { params: Promise<{ id: string }> };
const mine = (ownerEmail: string, id: string) => and(eq(jobApplications.id, id), eq(jobApplications.ownerEmail, ownerEmail));

export async function PATCH(request: Request, context: RouteContext) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid application id." }, { status: 400 });
  try {
    const patch = await parseBody(request, applicationPatchSchema, "Invalid application.");
    const [existing] = await db.select().from(jobApplications).where(mine(owner.email, id));
    if (!existing) throw new AppError("Application not found.", 404);
    const status = patch.status ?? existing.status;
    const appliedDate = patch.appliedDate !== undefined ? patch.appliedDate : existing.appliedDate;
    const [application] = await db.update(jobApplications)
      .set({ ...patch, appliedDate: appliedDate ?? (status !== "to_apply" && existing.status === "to_apply" ? dayOf(new Date()) : null), updatedAt: new Date() })
      .where(mine(owner.email, id)).returning();
    return NextResponse.json({ application });
  } catch (error) {
    return errorResponse(error, "Could not save the application.");
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid application id." }, { status: 400 });
  try {
    const [deleted] = await db.delete(jobApplications).where(mine(owner.email, id)).returning({ id: jobApplications.id });
    if (!deleted) throw new AppError("Application not found.", 404);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return errorResponse(error, "Could not delete the application.");
  }
}
