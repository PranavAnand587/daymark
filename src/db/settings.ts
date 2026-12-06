import { eq } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";

/** The user's settings row, created with defaults on first use. */
export async function getSettingsRow(ownerEmail: string) {
  const [existing] = await db.select().from(settings).where(eq(settings.ownerEmail, ownerEmail)).limit(1);
  if (existing) return existing;
  await db.insert(settings).values({ ownerEmail }).onConflictDoNothing();
  const [created] = await db.select().from(settings).where(eq(settings.ownerEmail, ownerEmail)).limit(1);
  if (!created) throw new Error("Settings could not be initialized.");
  return created;
}
