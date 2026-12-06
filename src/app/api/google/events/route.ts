import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { googleConnection } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { GoogleApiError, GoogleAuthError, getGoogleEvents } from "@/lib/google";
import { calendarEventsQuerySchema } from "@/lib/validation";

export async function GET(request: Request) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const params = new URL(request.url).searchParams;
  const parsed = calendarEventsQuerySchema.safeParse({ start: params.get("start"), end: params.get("end") });
  if (!parsed.success) return NextResponse.json({ error: "Invalid Google Calendar range.", details: parsed.error.issues }, { status: 400 });
  try {
    const [connection] = await db.select({ status: googleConnection.status }).from(googleConnection).where(eq(googleConnection.ownerEmail, owner.email)).limit(1);
    if (!connection || connection.status === "needs_reauth") return NextResponse.json({ error: "Reconnect Google Calendar.", details: { code: "needs_reauth" } }, { status: 409 });
    const events = await getGoogleEvents(owner.email, parsed.data.start, parsed.data.end);
    return NextResponse.json({ events });
  } catch (error) {
    if (error instanceof GoogleAuthError) return NextResponse.json({ error: error.message, details: { code: error.code } }, { status: 409 });
    if (error instanceof GoogleApiError) return NextResponse.json({ error: error.message }, { status: 502 });
    return NextResponse.json({ error: "Could not load Google Calendar events." }, { status: 502 });
  }
}
