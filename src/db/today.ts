import { and, asc, between, eq, gte, inArray, isNotNull, isNull, lte, max, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { dayBlocks, days, leetcodeAttempts, nextActions, settings, tasks } from "@/db/schema";
import { addDays, BAD_DAY, DAY_OFF, dayOf, defaultTemplate, elapsedSeconds, isoWeekday, isSetAside, isStale, MAX_BLOCKS, parseProblem, problemKey, redoDate, REPLACED, typeLabels, type BlockType, type TemplateBlock, type WeekTemplate } from "@/lib/blocks";
import { AppError } from "@/lib/http";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Block = typeof dayBlocks.$inferSelect;

const openStatuses = ["inbox", "next", "in_progress", "waiting"] as const;
const blockName = (block: Pick<Block, "type" | "label">) => block.label || typeLabels[block.type];

async function templateFor(tx: Tx, ownerEmail: string, date: string) {
  const [prefs] = await tx.select({ template: settings.weekTemplate }).from(settings).where(eq(settings.ownerEmail, ownerEmail));
  return (prefs?.template ?? defaultTemplate)[String(isoWeekday(date)) as keyof WeekTemplate];
}

async function insertBlocks(tx: Tx, ownerEmail: string, date: string, blocks: (TemplateBlock & { nextAction?: string; taskId?: string | null; badDay?: boolean; idempotencyKey?: string })[]) {
  if (!blocks.length) return [];
  const remembered = await tx.select().from(nextActions).where(eq(nextActions.ownerEmail, ownerEmail));
  const inUse = await tx.select({ redoId: dayBlocks.redoId }).from(dayBlocks).where(and(eq(dayBlocks.ownerEmail, ownerEmail), eq(dayBlocks.date, date), inArray(dayBlocks.status, ["planned", "running"]), isNotNull(dayBlocks.redoId)));
  const due = (await tx.select().from(leetcodeAttempts).where(and(eq(leetcodeAttempts.ownerEmail, ownerEmail), lte(leetcodeAttempts.redoOn, date))).orderBy(asc(leetcodeAttempts.redoOn), asc(leetcodeAttempts.createdAt)))
    .filter((attempt) => !inUse.some(({ redoId }) => redoId === attempt.id));
  const [last] = await tx.select({ value: max(dayBlocks.sortOrder) }).from(dayBlocks).where(and(eq(dayBlocks.ownerEmail, ownerEmail), eq(dayBlocks.date, date)));
  let order = last?.value ?? 0;
  return tx.insert(dayBlocks).values(blocks.map(({ minutes, nextAction, badDay, ...block }) => {
    const redo = block.type === "leetcode" && !nextAction ? due.shift() : undefined;
    const carried = remembered.find((entry) => entry.type === block.type && entry.label === block.label)?.text;
    const fallback = badDay ? block.type === "leetcode" ? "Solve one problem" : "Send one application" : "";
    return { ...block, ownerEmail, date, sortOrder: ++order, plannedMinutes: minutes, badDay, redoId: redo?.id, nextAction: nextAction || (redo ? `Redo: ${redo.problem}` : carried || fallback) };
  })).returning();
}

/**
 * Returns the day's row, locked until the transaction ends. Whoever inserts it also creates the blocks from the
 * template; a second tab waits on the primary key and then finds the day already there.
 */
async function openDay(tx: Tx, ownerEmail: string, date: string) {
  const [created] = await tx.insert(days).values({ ownerEmail, date }).onConflictDoNothing().returning();
  if (created) {
    await insertBlocks(tx, ownerEmail, date, await templateFor(tx, ownerEmail, date));
    return created;
  }
  const [day] = await tx.select().from(days).where(and(eq(days.ownerEmail, ownerEmail), eq(days.date, date))).for("update");
  return day;
}

const onDay = (ownerEmail: string, date: string) => and(eq(dayBlocks.ownerEmail, ownerEmail), eq(dayBlocks.date, date));

function visibleBlocks<T extends Block>(day: { dayOff: boolean; badDay: boolean }, blocks: T[]) {
  if (day.dayOff) return [];
  if (day.badDay) return [...blocks.filter((block) => block.badDay), ...blocks.filter((block) => !block.badDay && block.status === "done")].slice(0, MAX_BLOCKS);
  return blocks.filter((block) => !isSetAside(block));
}

export async function getToday(ownerEmail: string, now = new Date()) {
  const date = dayOf(now);
  const [existing] = await db.select().from(days).where(and(eq(days.ownerEmail, ownerEmail), eq(days.date, date)));
  const day = existing ?? await db.transaction((tx) => openDay(tx, ownerEmail, date));
  const [rows, deadlines] = await Promise.all([
    db.select({ block: dayBlocks, redoLink: leetcodeAttempts.link, taskTitle: tasks.title }).from(dayBlocks)
      .leftJoin(leetcodeAttempts, eq(dayBlocks.redoId, leetcodeAttempts.id)).leftJoin(tasks, eq(dayBlocks.taskId, tasks.id))
      .where(and(eq(dayBlocks.ownerEmail, ownerEmail), or(eq(dayBlocks.date, date), eq(dayBlocks.status, "running")))).orderBy(asc(dayBlocks.sortOrder)),
    db.select({ id: tasks.id, title: tasks.title, date: tasks.hardDeadline }).from(tasks)
      .where(and(eq(tasks.ownerEmail, ownerEmail), between(tasks.hardDeadline, date, addDays(date, 3)), inArray(tasks.status, openStatuses), isNull(tasks.parkedAt))).orderBy(asc(tasks.hardDeadline)),
  ]);
  const blocks = rows.map(({ block, ...extra }) => ({ ...block, ...extra }));
  return {
    date,
    now: now.toISOString(),
    dayOff: day.dayOff,
    badDay: day.badDay,
    blocks: visibleBlocks(day, blocks.filter((block) => block.date === date)),
    /** Left running past 04:00: it has to be closed before anything else can start. */
    leftover: blocks.find((block) => block.date !== date) ?? null,
    deadlines,
  };
}

async function lockBlock(tx: Tx, ownerEmail: string, id: string) {
  const [block] = await tx.select().from(dayBlocks).where(and(eq(dayBlocks.id, id), eq(dayBlocks.ownerEmail, ownerEmail))).for("update");
  if (!block) throw new AppError("Block not found.", 404);
  return block;
}

async function saveBlock(tx: Tx, id: string, patch: Partial<typeof dayBlocks.$inferInsert>) {
  const [block] = await tx.update(dayBlocks).set({ ...patch, updatedAt: new Date() }).where(eq(dayBlocks.id, id)).returning();
  return block;
}

async function rememberNextAction(tx: Tx, block: Pick<Block, "ownerEmail" | "type" | "label">, text: string) {
  await tx.insert(nextActions).values({ ownerEmail: block.ownerEmail, type: block.type, label: block.label, text })
    .onConflictDoUpdate({ target: [nextActions.ownerEmail, nextActions.type, nextActions.label], set: { text, updatedAt: new Date() } });
}

export async function startBlock(ownerEmail: string, id: string, now = new Date()) {
  return db.transaction(async (tx) => {
    // Locking the day makes two quick starts take turns, so the second gets the message below.
    await openDay(tx, ownerEmail, dayOf(now));
    const block = await lockBlock(tx, ownerEmail, id);
    if (block.status === "running") return block;
    if (block.status !== "planned") throw new AppError("That block is already closed.");
    if (block.date !== dayOf(now)) throw new AppError("That block belongs to another day.");
    const [running] = await tx.select().from(dayBlocks).where(and(eq(dayBlocks.ownerEmail, ownerEmail), eq(dayBlocks.status, "running")));
    if (running) throw new AppError(`${blockName(running)} is still running. Pause or finish it first.`);
    return saveBlock(tx, id, { status: "running", runningSince: now, startedAt: block.startedAt ?? now });
  });
}

/** Seconds worked by the time the block stopped. A forgotten timer needs the real time from the user. */
function stop(block: Block, now: Date, at?: Date) {
  if (!block.runningSince) return { seconds: block.accumulatedSeconds, stoppedAt: now };
  if (!at && isStale(block.runningSince, now)) throw new AppError("This has been running for over 4 hours. When did you really finish?");
  const stoppedAt = at && at < now ? at : now;
  if (stoppedAt < block.runningSince) throw new AppError("The finish time is before the block started.", 400);
  return { seconds: elapsedSeconds(block, stoppedAt.getTime()), stoppedAt };
}

export async function pauseBlock(ownerEmail: string, id: string, at?: Date, now = new Date()) {
  return db.transaction(async (tx) => {
    const block = await lockBlock(tx, ownerEmail, id);
    if (block.status !== "running") return block;
    return saveBlock(tx, id, { status: "planned", runningSince: null, accumulatedSeconds: stop(block, now, at).seconds });
  });
}

export interface FinishInput { proof: string; nextAction: string; at?: Date; minutes?: number; leetcode?: { solvedAlone: boolean; pattern: string } }

export async function finishBlock(ownerEmail: string, id: string, input: FinishInput, now = new Date()) {
  return db.transaction(async (tx) => {
    const block = await lockBlock(tx, ownerEmail, id);
    // A retried request after a lost response must not log the work twice.
    if (block.status === "done") return block;
    if (block.status === "skipped") throw new AppError("That block was skipped. Bring it back first.");
    if (!block.startedAt && !input.minutes) throw new AppError("The timer never ran. How many minutes did you spend?", 400);
    if (block.type === "leetcode" && !input.leetcode) throw new AppError("Did you solve it alone?", 400);
    const { seconds, stoppedAt } = stop(block, now, input.at);
    let proof = input.proof;
    if (block.type === "leetcode" && input.leetcode) {
      await recordAttempt(tx, ownerEmail, { ...parseProblem(proof), ...input.leetcode, date: block.date });
      proof = `${proof} (${input.leetcode.solvedAlone ? "solved alone" : "needed help"})`;
    }
    await rememberNextAction(tx, block, input.nextAction);
    if (input.nextAction) {
      await tx.update(dayBlocks).set({ nextAction: input.nextAction }).where(and(onDay(ownerEmail, block.date), eq(dayBlocks.type, block.type), eq(dayBlocks.label, block.label), eq(dayBlocks.status, "planned"), eq(dayBlocks.nextAction, "")));
    }
    return saveBlock(tx, id, {
      status: "done", runningSince: null, accumulatedSeconds: seconds, startedAt: block.startedAt ?? now, finishedAt: stoppedAt,
      actualMinutes: block.startedAt ? Math.max(1, Math.round(seconds / 60)) : input.minutes, proof,
    });
  });
}

/** Banks the time worked so far, except when the timer was clearly forgotten. */
const banked = (block: Block, now: Date) => block.runningSince && !isStale(block.runningSince, now) ? elapsedSeconds(block, now.getTime()) : block.accumulatedSeconds;

export async function skipBlock(ownerEmail: string, id: string, reason: string, now = new Date()) {
  return db.transaction(async (tx) => {
    const block = await lockBlock(tx, ownerEmail, id);
    if (block.status === "skipped") return block;
    if (block.status === "done") throw new AppError("That block is already done.");
    return saveBlock(tx, id, { status: "skipped", runningSince: null, accumulatedSeconds: banked(block, now), skipReason: reason || null });
  });
}

export async function restoreBlock(ownerEmail: string, id: string, now = new Date()) {
  return db.transaction(async (tx) => {
    const block = await lockBlock(tx, ownerEmail, id);
    if (block.status !== "skipped") return block;
    if (block.date !== dayOf(now) || isSetAside(block)) throw new AppError("That block can’t be brought back.");
    return saveBlock(tx, id, { status: "planned", skipReason: null });
  });
}

/** True for exactly one caller, so two open devices don't both ring. */
export async function claimAlert(ownerEmail: string, id: string, now = new Date()) {
  const claimed = await db.update(dayBlocks).set({ notifiedAt: now }).where(and(eq(dayBlocks.id, id), eq(dayBlocks.ownerEmail, ownerEmail), eq(dayBlocks.status, "running"), isNull(dayBlocks.notifiedAt))).returning({ id: dayBlocks.id });
  return claimed.length > 0;
}

export interface BlockInput { type: BlockType; label: string; plannedMinutes: number; nextAction: string; taskId: string | null }

export async function addBlock(ownerEmail: string, input: BlockInput & { idempotencyKey: string }, now = new Date()) {
  const date = dayOf(now);
  return db.transaction(async (tx) => {
    const day = await openDay(tx, ownerEmail, date);
    const [duplicate] = await tx.select().from(dayBlocks).where(and(eq(dayBlocks.ownerEmail, ownerEmail), eq(dayBlocks.idempotencyKey, input.idempotencyKey)));
    if (duplicate) return duplicate;
    if (day.dayOff || day.badDay) throw new AppError(day.dayOff ? "Today is a day off." : "Undo the bad day to change today’s blocks.");
    if (visibleBlocks(day, await tx.select().from(dayBlocks).where(onDay(ownerEmail, date))).length >= MAX_BLOCKS) throw new AppError(`A day holds ${MAX_BLOCKS} blocks at most.`);
    const [block] = await insertBlocks(tx, ownerEmail, date, [{ type: input.type, label: input.label, minutes: input.plannedMinutes, nextAction: input.nextAction, taskId: input.taskId, idempotencyKey: input.idempotencyKey }]);
    return block;
  });
}

export async function editBlock(ownerEmail: string, id: string, patch: Partial<BlockInput>) {
  return db.transaction(async (tx) => {
    const block = await lockBlock(tx, ownerEmail, id);
    if (block.status === "done" || block.status === "skipped") throw new AppError("That block is already closed.");
    const saved = await saveBlock(tx, id, {
      ...patch,
      // A longer plan deserves its own alert.
      ...(patch.plannedMinutes && patch.plannedMinutes !== block.plannedMinutes ? { notifiedAt: null } : {}),
      ...(patch.type && patch.type !== "leetcode" ? { redoId: null } : {}),
    });
    // A redo only borrows the slot; the usual next action for LeetCode stays as it was.
    if (patch.nextAction !== undefined && patch.nextAction !== block.nextAction && !saved.redoId) await rememberNextAction(tx, saved, patch.nextAction);
    return saved;
  });
}

export async function removeBlock(ownerEmail: string, id: string) {
  return db.transaction(async (tx) => {
    const block = await lockBlock(tx, ownerEmail, id);
    if (block.status !== "planned" || block.startedAt || block.badDay) throw new AppError("Only a block you haven’t started can be removed. Skip it instead.");
    await tx.delete(dayBlocks).where(eq(dayBlocks.id, id));
  });
}

export async function reorderBlocks(ownerEmail: string, ids: string[], now = new Date()) {
  await db.transaction(async (tx) => {
    await openDay(tx, ownerEmail, dayOf(now));
    for (const [index, id] of ids.entries()) await tx.update(dayBlocks).set({ sortOrder: index + 1 }).where(and(onDay(ownerEmail, dayOf(now)), eq(dayBlocks.id, id)));
  });
}

/** Fills an empty day, or turns a day off back into a normal one. Pressing it twice adds nothing. */
export async function loadTemplate(ownerEmail: string, now = new Date()) {
  const date = dayOf(now);
  await db.transaction(async (tx) => {
    const day = await openDay(tx, ownerEmail, date);
    if (day.dayOff) {
      await tx.update(days).set({ dayOff: false, updatedAt: now }).where(and(eq(days.ownerEmail, ownerEmail), eq(days.date, date)));
      await tx.update(dayBlocks).set({ status: "planned", skipReason: null }).where(and(onDay(ownerEmail, date), eq(dayBlocks.skipReason, DAY_OFF)));
    }
    const blocks = await tx.select().from(dayBlocks).where(onDay(ownerEmail, date));
    if (visibleBlocks({ ...day, dayOff: false }, blocks).length) return;
    const template = await templateFor(tx, ownerEmail, date);
    if (!template.length) throw new AppError("Your template has nothing on this weekday. Add a block, or edit it in Settings.");
    await insertBlocks(tx, ownerEmail, date, template);
  });
}

export async function startBadDay(ownerEmail: string, now = new Date()) {
  const date = dayOf(now);
  await db.transaction(async (tx) => {
    const day = await openDay(tx, ownerEmail, date);
    if (day.badDay) return;
    if (day.dayOff) throw new AppError("Today is already a day off.");
    const open = await tx.select().from(dayBlocks).where(and(onDay(ownerEmail, date), inArray(dayBlocks.status, ["planned", "running"]))).for("update");
    for (const block of open) await saveBlock(tx, block.id, { status: "skipped", runningSince: null, accumulatedSeconds: banked(block, now), skipReason: BAD_DAY });
    await insertBlocks(tx, ownerEmail, date, [{ type: "leetcode", label: "", minutes: 30, badDay: true }, { type: "jobs", label: "", minutes: 15, badDay: true }]);
    await tx.update(days).set({ badDay: true, updatedAt: now }).where(and(eq(days.ownerEmail, ownerEmail), eq(days.date, date)));
  });
}

export async function undoBadDay(ownerEmail: string, now = new Date()) {
  const date = dayOf(now);
  await db.transaction(async (tx) => {
    const day = await openDay(tx, ownerEmail, date);
    if (!day.badDay) return;
    const blocks = await tx.select().from(dayBlocks).where(onDay(ownerEmail, date)).orderBy(asc(dayBlocks.sortOrder)).for("update");
    const originals = blocks.filter((block) => block.skipReason === BAD_DAY);
    for (const short of blocks.filter((block) => block.badDay)) {
      if (!short.startedAt) { await tx.delete(dayBlocks).where(eq(dayBlocks.id, short.id)); continue; }
      if (short.status === "skipped") { await saveBlock(tx, short.id, { badDay: false, skipReason: REPLACED }); continue; }
      // Work already begun is never thrown away: it takes the place of the original block of that type.
      const original = originals.findIndex((block) => block.type === short.type);
      const [replaced] = original >= 0 ? originals.splice(original, 1) : [];
      await saveBlock(tx, short.id, { badDay: false, ...(replaced ? { sortOrder: replaced.sortOrder } : {}) });
      if (replaced) await saveBlock(tx, replaced.id, { skipReason: REPLACED });
    }
    for (const block of originals) await saveBlock(tx, block.id, { status: "planned", skipReason: null });
    await tx.update(days).set({ badDay: false, updatedAt: now }).where(and(eq(days.ownerEmail, ownerEmail), eq(days.date, date)));
  });
}

export async function setDaysOff(ownerEmail: string, from: string, to: string, off: boolean) {
  const inRange = and(eq(days.ownerEmail, ownerEmail), between(days.date, from, to));
  const blocksInRange = and(eq(dayBlocks.ownerEmail, ownerEmail), between(dayBlocks.date, from, to));
  await db.transaction(async (tx) => {
    if (off) {
      const dates: string[] = [];
      for (let date = from; date <= to; date = addDays(date, 1)) dates.push(date);
      await tx.insert(days).values(dates.map((date) => ({ ownerEmail, date, dayOff: true }))).onConflictDoUpdate({ target: [days.ownerEmail, days.date], set: { dayOff: true, updatedAt: new Date() } });
      const [running] = await tx.select().from(dayBlocks).where(and(blocksInRange, eq(dayBlocks.status, "running")));
      if (running) throw new AppError(`${blockName(running)} is still running. Finish or skip it first.`);
      await tx.update(dayBlocks).set({ status: "skipped", skipReason: DAY_OFF }).where(and(blocksInRange, eq(dayBlocks.status, "planned")));
      return;
    }
    await tx.update(days).set({ dayOff: false, updatedAt: new Date() }).where(inRange);
    await tx.update(dayBlocks).set({ status: "planned", skipReason: null }).where(and(blocksInRange, eq(dayBlocks.skipReason, DAY_OFF)));
    // Days that never had blocks go back to "not opened yet", so the template fills them as usual.
    await tx.delete(days).where(and(inRange, sql`not exists (select 1 from ${dayBlocks} where ${dayBlocks.ownerEmail} = ${days.ownerEmail} and ${dayBlocks.date} = ${days.date})`));
  });
}

export async function upcomingDaysOff(ownerEmail: string, now = new Date()) {
  const rows = await db.select({ date: days.date }).from(days).where(and(eq(days.ownerEmail, ownerEmail), eq(days.dayOff, true), gte(days.date, dayOf(now)))).orderBy(asc(days.date));
  const ranges: { from: string; to: string }[] = [];
  for (const { date } of rows) {
    const last = ranges.at(-1);
    if (last && addDays(last.to, 1) === date) last.to = date; else ranges.push({ from: date, to: date });
  }
  return ranges;
}

export async function recordAttempt(tx: Tx, ownerEmail: string, input: { problem: string; link: string | null; pattern: string; solvedAlone: boolean; date: string; idempotencyKey?: string }) {
  if (input.idempotencyKey) {
    const [duplicate] = await tx.select().from(leetcodeAttempts).where(and(eq(leetcodeAttempts.ownerEmail, ownerEmail), eq(leetcodeAttempts.idempotencyKey, input.idempotencyKey)));
    if (duplicate) return duplicate;
  }
  const key = problemKey(input.problem, input.link);
  const pending = (await tx.select().from(leetcodeAttempts).where(and(eq(leetcodeAttempts.ownerEmail, ownerEmail), isNotNull(leetcodeAttempts.redoOn))).for("update"))
    .filter((attempt) => problemKey(attempt.problem, attempt.link) === key);
  if (pending.length) await tx.update(leetcodeAttempts).set({ redoOn: null, updatedAt: new Date() }).where(inArray(leetcodeAttempts.id, pending.map((attempt) => attempt.id)));
  const [attempt] = await tx.insert(leetcodeAttempts).values({
    ...input, ownerEmail, link: input.link ?? pending[0]?.link, pattern: input.pattern || pending[0]?.pattern || null,
    redoOn: redoDate(input.date, input.solvedAlone, pending.length > 0),
  }).returning();
  return attempt;
}
