import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { jobApplications } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { dayOf } from "@/lib/blocks";
import { AppError, errorResponse, parseBody } from "@/lib/http";
import { applicationCreateSchema } from "@/lib/validation";

export async function GET() {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  try {
    return NextResponse.json({ applications: await db.select().from(jobApplications).where(eq(jobApplications.ownerEmail, owner.email)).orderBy(desc(jobApplications.updatedAt)) });
  } catch (error) {
    return errorResponse(error, "Could not load applications.");
  }
}

export async function POST(request: Request) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  try {
    const input = await parseBody(request, applicationCreateSchema, "Invalid application.");
    // An application marked as sent without a date was sent today.
    const appliedDate = input.appliedDate ?? (input.status && input.status !== "to_apply" ? dayOf(new Date()) : null);
    const [created] = await db.insert(jobApplications).values({ ...input, appliedDate, ownerEmail: owner.email }).onConflictDoNothing({ target: jobApplications.idempotencyKey }).returning();
    if (created) return NextResponse.json({ application: created }, { status: 201 });
    const [existing] = await db.select().from(jobApplications).where(and(eq(jobApplications.ownerEmail, owner.email), eq(jobApplications.idempotencyKey, input.idempotencyKey)));
    if (!existing) throw new AppError("Duplicate request key.");
    return NextResponse.json({ application: existing });
  } catch (error) {
    return errorResponse(error, "Could not add the application.");
  }
}
