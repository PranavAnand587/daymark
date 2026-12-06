import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { googleConnection } from "@/db/schema";
import { requireOwner } from "@/lib/auth";

export async function GET() {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  try {
    const [connection] = await db.select({ googleAccountEmail: googleConnection.googleAccountEmail, status: googleConnection.status, lastEventFetchAt: googleConnection.lastEventFetchAt }).from(googleConnection).where(eq(googleConnection.ownerEmail, owner.email)).limit(1);
    return NextResponse.json({ status: connection?.status ?? "needs_reauth", connectedEmail: connection?.googleAccountEmail ?? null, lastEventFetchAt: connection?.lastEventFetchAt?.toISOString() ?? null });
  } catch {
    return NextResponse.json({ error: "Could not load Google Calendar status." }, { status: 500 });
  }
}
