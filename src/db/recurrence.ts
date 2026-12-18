import { and, desc, eq, ne } from "drizzle-orm";
import { DateTime } from "luxon";
import type { db } from "@/db";
import { taskTags, tasks, timeBlocks } from "@/db/schema";
import { nextOccurrence, recurrenceRules, type Recurrence } from "@/lib/recurrence";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type TaskRow = typeof tasks.$inferSelect;

/**
 * When a repeating task is completed, create its next occurrence (same fields, tags, and a time block at the same
 * local time if it had one). The rule moves to the new task so un-completing and re-completing can't duplicate it.
 */
export async function spawnNextOccurrence(tx: Tx, task: TaskRow, timezone: string) {
  const rule = task.recurrence as Recurrence | null;
  if (!rule || !recurrenceRules.includes(rule)) return null;
  const today = DateTime.now().setZone(timezone).toISODate()!;
  const [lastBlock] = await tx.select().from(timeBlocks)
    .where(and(eq(timeBlocks.taskId, task.id), eq(timeBlocks.ownerEmail, task.ownerEmail), ne(timeBlocks.status, "cancelled")))
    .orderBy(desc(timeBlocks.startAt)).limit(1);
  const blockStart = lastBlock ? DateTime.fromJSDate(lastBlock.startAt).setZone(timezone) : null;
  const anchor = task.hardDeadline ?? task.softDeadline ?? blockStart?.toISODate() ?? today;
  let next = nextOccurrence(anchor, rule);
  // Catch up past missed occurrences, so finishing an old daily task doesn't create one dated yesterday.
  while (next < today) next = nextOccurrence(next, rule);

  await tx.update(tasks).set({ recurrence: null }).where(eq(tasks.id, task.id));
  const [created] = await tx.insert(tasks).values({
    ownerEmail: task.ownerEmail,
    projectId: task.projectId,
    parentId: task.parentId,
    title: task.title,
    description: task.description,
    status: task.projectId ? "next" : "inbox",
    priority: task.priority,
    hardDeadline: task.hardDeadline ? next : null,
    // With no deadline and no block, the soft deadline is what puts the next one on your radar.
    softDeadline: task.softDeadline || (!task.hardDeadline && !lastBlock) ? next : null,
    estimatedMinutes: task.estimatedMinutes,
    recurrence: rule,
    sortOrder: task.sortOrder,
  }).returning();
  const tagRows = await tx.select({ tagId: taskTags.tagId }).from(taskTags).where(eq(taskTags.taskId, task.id));
  if (tagRows.length) await tx.insert(taskTags).values(tagRows.map(({ tagId }) => ({ taskId: created.id, tagId }))).onConflictDoNothing();
  if (lastBlock && blockStart) {
    const start = DateTime.fromISO(next, { zone: timezone }).set({ hour: blockStart.hour, minute: blockStart.minute });
    const minutes = (lastBlock.endAt.getTime() - lastBlock.startAt.getTime()) / 60_000;
    await tx.insert(timeBlocks).values({ ownerEmail: task.ownerEmail, taskId: created.id, title: created.title, startAt: start.toJSDate(), endAt: start.plus({ minutes }).toJSDate() });
  }
  return created;
}
