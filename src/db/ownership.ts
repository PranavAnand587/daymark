import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { projects, tags, tasks } from "@/db/schema";

// Checks for ids a request points at (projectId, taskId, tagIds), so nobody can attach their rows to another user's.
export async function ownsProject(ownerEmail: string, id: string) {
  const [row] = await db.select({ id: projects.id }).from(projects).where(and(eq(projects.id, id), eq(projects.ownerEmail, ownerEmail))).limit(1);
  return Boolean(row);
}

export async function ownsTask(ownerEmail: string, id: string) {
  const [row] = await db.select({ id: tasks.id }).from(tasks).where(and(eq(tasks.id, id), eq(tasks.ownerEmail, ownerEmail))).limit(1);
  return Boolean(row);
}

export async function ownsTags(ownerEmail: string, ids: readonly string[]) {
  const unique = [...new Set(ids)];
  if (!unique.length) return true;
  const rows = await db.select({ id: tags.id }).from(tags).where(and(inArray(tags.id, unique), eq(tags.ownerEmail, ownerEmail)));
  return rows.length === unique.length;
}
