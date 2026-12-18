import { DateTime } from "luxon";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { ZodError } from "zod";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { getSettingsRow } from "@/db/settings";
import { requireOwner } from "@/lib/auth";
import { settingsPatchSchema } from "@/lib/validation";
import { readJsonBody } from "@/lib/http";

export async function GET() {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  try {
    return NextResponse.json({ settings: await getSettingsRow(owner.email), morningEmailAvailable: Boolean(process.env.RESEND_API_KEY) });
  } catch {
    return NextResponse.json({ error: "Could not load settings." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  try {
    const body = await readJsonBody(request);
    if (!body.ok) return body.response;
    const parsed = settingsPatchSchema.safeParse(body.value);
    if (!parsed.success) return NextResponse.json({ error: "Invalid settings.", details: parsed.error.issues }, { status: 400 });
    if (parsed.data.timezone && !DateTime.now().setZone(parsed.data.timezone).isValid) {
      return NextResponse.json({ error: "Timezone must be a valid IANA timezone." }, { status: 400 });
    }
    await getSettingsRow(owner.email);
    const [updated] = await db.update(settings).set({ ...parsed.data, updatedAt: new Date() }).where(eq(settings.ownerEmail, owner.email)).returning();
    return NextResponse.json({ settings: updated });
  } catch (error) {
    if (error instanceof ZodError) return NextResponse.json({ error: "Invalid settings.", details: error.issues }, { status: 400 });
    return NextResponse.json({ error: "Could not save settings." }, { status: 500 });
  }
}
