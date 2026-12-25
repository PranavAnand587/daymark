import { and, asc, between, eq, inArray, isNotNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { dayBlocks, days, jobApplications, leetcodeAttempts, weekReviews } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { addDays, dayOf, weekStartOf } from "@/lib/blocks";
import { errorResponse, parseBody } from "@/lib/http";
import { weekQuerySchema, weekReviewSchema } from "@/lib/validation";
import { summarizeWeek } from "@/lib/week";

export async function GET(request: Request) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const today = dayOf(new Date());
  const parsed = weekQuerySchema.safeParse(new URL(request.url).searchParams.get("start") ?? weekStartOf(today));
  if (!parsed.success) return NextResponse.json({ error: "Invalid week.", details: parsed.error.issues }, { status: 400 });
  const weekStart = parsed.data;
  const from = addDays(weekStart, -7);
  const to = addDays(weekStart, 6);
  try {
    const [blocks, dayRows, attempts, applications, [review]] = await Promise.all([
      db.select().from(dayBlocks).where(and(eq(dayBlocks.ownerEmail, owner.email), between(dayBlocks.date, from, to))).orderBy(asc(dayBlocks.date), asc(dayBlocks.sortOrder)),
      db.select().from(days).where(and(eq(days.ownerEmail, owner.email), between(days.date, from, to))),
      db.select({ date: leetcodeAttempts.date, solvedAlone: leetcodeAttempts.solvedAlone }).from(leetcodeAttempts).where(and(eq(leetcodeAttempts.ownerEmail, owner.email), between(leetcodeAttempts.date, weekStart, to))),
      db.select().from(jobApplications).where(and(eq(jobApplications.ownerEmail, owner.email), isNotNull(jobApplications.appliedDate), inArray(jobApplications.status, ["applied", "interview", "offer", "rejected"]))).orderBy(asc(jobApplications.appliedDate)),
      db.select().from(weekReviews).where(and(eq(weekReviews.ownerEmail, owner.email), eq(weekReviews.weekStart, weekStart))),
    ]);
    return NextResponse.json({
      week: summarizeWeek({ weekStart, blocks, days: dayRows, attempts, applications }),
      gotInTheWay: review?.gotInTheWay ?? "",
      waiting: applications.filter((application) => application.status === "applied" && !application.nextAction && application.appliedDate! <= addDays(today, -7))
        .map(({ id, company, role, appliedDate }) => ({ id, company, role, appliedDate })),
    });
  } catch (error) {
    return errorResponse(error, "Could not load the week.");
  }
}

export async function PUT(request: Request) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  try {
    const input = await parseBody(request, weekReviewSchema, "Invalid note.");
    await db.insert(weekReviews).values({ ownerEmail: owner.email, ...input })
      .onConflictDoUpdate({ target: [weekReviews.ownerEmail, weekReviews.weekStart], set: { gotInTheWay: input.gotInTheWay, updatedAt: new Date() } });
    return NextResponse.json({ saved: true });
  } catch (error) {
    return errorResponse(error, "Could not save the note.");
  }
}
