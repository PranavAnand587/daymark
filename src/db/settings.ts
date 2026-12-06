import { eq } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";

export async function getSettingsRow() {
  const [existing] = await db.select().from(settings).where(eq(settings.id, 1)).limit(1);
  if (existing) return existing;
  await db.insert(settings).values({ id: 1 }).onConflictDoNothing();
  const [created] = await db.select().from(settings).where(eq(settings.id, 1)).limit(1);
  if (!created) throw new Error("Settings could not be initialized.");
  return created;
}
