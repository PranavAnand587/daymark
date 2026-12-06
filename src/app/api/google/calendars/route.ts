import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { googleConnection } from "@/db/schema";
import { getSettingsRow } from "@/db/settings";
import { GoogleApiError, GoogleAuthError, getGoogleCalendars } from "@/lib/google";
import { requireOwner } from "@/lib/auth";

export async function GET() {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  try {
    const [connection] = await db.select({ status: googleConnection.status }).from(googleConnection).where(eq(googleConnection.ownerEmail, owner.email)).limit(1);
    if (!connection || connection.status === "needs_reauth") return NextResponse.json({ error: "Reconnect Google Calendar.", details: { code: "needs_reauth" } }, { status: 409 });
    const [calendars, prefs] = await Promise.all([getGoogleCalendars(owner.email, { fresh: true }), getSettingsRow(owner.email)]);
    const selectedIds = prefs.selectedCalendarIds.length ? prefs.selectedCalendarIds : [calendars.find((calendar) => calendar.primary)?.id ?? "primary"];
    return NextResponse.json({ calendars: calendars.map((calendar) => ({ ...calendar, selected: selectedIds.includes(calendar.id) })) });
  } catch (error) {
    if (error instanceof GoogleAuthError) return NextResponse.json({ error: error.message, details: { code: error.code } }, { status: 409 });
    if (error instanceof GoogleApiError) return NextResponse.json({ error: error.message }, { status: 502 });
    return NextResponse.json({ error: "Could not load Google calendars." }, { status: 502 });
  }
}
