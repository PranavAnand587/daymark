import { and, eq, gte, inArray, lte, ne, or } from "drizzle-orm";
import { DateTime } from "luxon";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { tasks, timeBlocks } from "@/db/schema";
import { getSettingsRow } from "@/db/settings";
import { requireOwner } from "@/lib/auth";
import { buildDigest, type DigestItem } from "@/lib/digest";
import { getGoogleEvents } from "@/lib/google";
import { ownerEmail } from "@/lib/owner";
import { siteUrl } from "@/lib/env";

/** Vercel Cron calls this once a day (see vercel.json) with `Authorization: Bearer $CRON_SECRET`. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const email = ownerEmail();
  if (!email) return NextResponse.json({ error: "OWNER_EMAIL is not set." }, { status: 500 });
  const prefs = await getSettingsRow(email);
  if (!prefs.morningEmail) return NextResponse.json({ sent: false, reason: "Morning email is off in Settings." });
  return send(email);
}

/** "Send one now" from Settings. */
export async function POST() {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  return send(owner.email);
}

async function send(email: string) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "Email isn’t set up: add RESEND_API_KEY on the server." }, { status: 503 });
  try {
    const prefs = await getSettingsRow(email);
    const now = DateTime.now().setZone(prefs.timezone);
    const today = now.toISODate()!;
    const tomorrow = now.plus({ days: 1 }).toISODate()!;
    const dayStart = now.startOf("day");
    const dayEnd = dayStart.plus({ days: 1 });
    const [dueTasks, blocks, google] = await Promise.all([
      db.select({ title: tasks.title, hardDeadline: tasks.hardDeadline, softDeadline: tasks.softDeadline }).from(tasks).where(and(
        eq(tasks.ownerEmail, email),
        inArray(tasks.status, ["inbox", "next", "in_progress", "waiting"]),
        or(lte(tasks.hardDeadline, tomorrow), lte(tasks.softDeadline, today)),
      )),
      db.select({ title: timeBlocks.title, startAt: timeBlocks.startAt, endAt: timeBlocks.endAt }).from(timeBlocks).where(and(
        eq(timeBlocks.ownerEmail, email), ne(timeBlocks.status, "cancelled"),
        gte(timeBlocks.startAt, dayStart.toJSDate()), lte(timeBlocks.startAt, dayEnd.toJSDate()),
      )),
      // The email still goes out if Google is unavailable; it just lists Daymark's own blocks.
      getGoogleEvents(email, dayStart.toISO()!, dayEnd.toISO()!).catch(() => []),
    ]);
    const schedule: DigestItem[] = [
      ...blocks.map((block) => ({ title: block.title, start: block.startAt.toISOString(), end: block.endAt.toISOString(), source: "daymark" as const })),
      ...google.map((event) => ({ title: event.title, start: event.start, end: event.end, allDay: event.allDay, source: "google" as const })),
    ];
    // Soft deadlines only matter on the day; a hard one tomorrow still makes the list.
    const relevant = dueTasks.filter((task) => (task.hardDeadline && task.hardDeadline <= tomorrow) || (task.softDeadline && task.softDeadline <= today));
    const digest = buildDigest({ today, timezone: prefs.timezone, timeFormat: prefs.timeFormat, tasks: relevant, schedule, appUrl: `${siteUrl}/calendar` });
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ from: process.env.DIGEST_FROM || "Daymark <onboarding@resend.dev>", to: [email], subject: digest.subject, html: digest.html, text: digest.text }),
    });
    if (!response.ok) {
      const detail = await response.json().catch(() => ({})) as { message?: string };
      return NextResponse.json({ error: `The email service refused it${detail.message ? `: ${detail.message}` : "."}` }, { status: 502 });
    }
    return NextResponse.json({ sent: true });
  } catch {
    return NextResponse.json({ error: "Could not build the morning email." }, { status: 500 });
  }
}
