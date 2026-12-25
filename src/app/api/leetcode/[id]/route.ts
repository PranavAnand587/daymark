import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { leetcodeAttempts } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { AppError, errorResponse } from "@/lib/http";
import { uuidSchema } from "@/lib/validation";

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid problem id." }, { status: 400 });
  try {
    const [deleted] = await db.delete(leetcodeAttempts).where(and(eq(leetcodeAttempts.id, id), eq(leetcodeAttempts.ownerEmail, owner.email))).returning({ id: leetcodeAttempts.id });
    if (!deleted) throw new AppError("Problem not found.", 404);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return errorResponse(error, "Could not delete the problem.");
  }
}
