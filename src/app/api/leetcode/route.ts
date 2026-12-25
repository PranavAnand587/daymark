import { desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { leetcodeAttempts } from "@/db/schema";
import { recordAttempt } from "@/db/today";
import { requireOwner } from "@/lib/auth";
import { dayOf, parseProblem } from "@/lib/blocks";
import { errorResponse, parseBody } from "@/lib/http";
import { attemptCreateSchema } from "@/lib/validation";

export async function GET() {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  try {
    return NextResponse.json({ attempts: await db.select().from(leetcodeAttempts).where(eq(leetcodeAttempts.ownerEmail, owner.email)).orderBy(desc(leetcodeAttempts.date), desc(leetcodeAttempts.createdAt)) });
  } catch (error) {
    return errorResponse(error, "Could not load problems.");
  }
}

/** Logs a problem solved outside a LeetCode block. */
export async function POST(request: Request) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  try {
    const { problem, ...input } = await parseBody(request, attemptCreateSchema, "Invalid problem.");
    const attempt = await db.transaction((tx) => recordAttempt(tx, owner.email, { ...input, ...parseProblem(problem), date: dayOf(new Date()) }));
    return NextResponse.json({ attempt }, { status: 201 });
  } catch (error) {
    return errorResponse(error, "Could not log the problem.");
  }
}
