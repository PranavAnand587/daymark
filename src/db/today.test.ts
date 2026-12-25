import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as schema from "@/db/schema";

// A throwaway in-memory Postgres with the real migrations, so these never touch the live database.
const memory = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/db", () => ({ get db() { return memory.db; } }));

import { addBlock, claimAlert, editBlock, finishBlock, getToday, loadTemplate, pauseBlock, removeBlock, reorderBlocks, restoreBlock, setDaysOff, skipBlock, startBadDay, startBlock, undoBadDay, upcomingDaysOff } from "@/db/today";
import { defaultTemplate } from "@/lib/blocks";

const me = "me@example.com";
const at = (iso: string) => new Date(`${iso}+05:30`);
// Monday 5 January 2026.
const monday = at("2026-01-05T09:00:00");
const db = drizzle(new PGlite(), { schema });
const { dayBlocks, days, leetcodeAttempts, settings, tasks } = schema;
const finish = (id: string, now: Date, extra: Partial<Parameters<typeof finishBlock>[2]> = {}) => finishBlock(me, id, { proof: "Did it", nextAction: "", ...extra }, now);
const block = async (type: string, now = monday) => (await getToday(me, now)).blocks.find((item) => item.type === type)!;

beforeAll(async () => { memory.db = db; await migrate(db, { migrationsFolder: "drizzle" }); }, 60_000);
beforeEach(async () => { for (const table of [dayBlocks, days, leetcodeAttempts, schema.nextActions, settings, tasks]) await db.delete(table); });

describe("opening a day", () => {
  it("creates the template's blocks in order", async () => {
    const today = await getToday(me, monday);
    expect(today.blocks.map((item) => [item.type, item.label, item.plannedMinutes])).toEqual([["learning", "Stage work", 120], ["leetcode", "", 60], ["jobs", "", 90], ["paid_work", "", 90]]);
  });

  it("creates it once, even when several tabs open together", async () => {
    await Promise.all(Array.from({ length: 5 }, () => getToday(me, monday)));
    await loadTemplate(me, monday);
    expect(await db.select().from(dayBlocks)).toHaveLength(4);
    expect(await db.select().from(days)).toHaveLength(1);
  });

  it("changes day at 04:00, not midnight", async () => {
    await getToday(me, monday);
    expect((await getToday(me, at("2026-01-06T03:59:59"))).date).toBe("2026-01-05");
    const tuesday = await getToday(me, at("2026-01-06T04:00:00"));
    expect(tuesday.date).toBe("2026-01-06");
    expect(tuesday.blocks[0].label).toBe("Maths");
  });

  it("keeps the template when today is edited, and today when the template is edited", async () => {
    await editBlock(me, (await block("learning")).id, { plannedMinutes: 30 });
    expect((await getToday(me, at("2026-01-07T09:00:00"))).blocks[0].plannedMinutes).toBe(120);
    await db.insert(settings).values({ ownerEmail: me, weekTemplate: { ...defaultTemplate, 1: [] } });
    expect((await getToday(me, monday)).blocks).toHaveLength(4);
  });

  it("refills a day that was emptied, once", async () => {
    for (const item of (await getToday(me, monday)).blocks) await removeBlock(me, item.id);
    expect((await getToday(me, monday)).blocks).toHaveLength(0);
    await Promise.all([loadTemplate(me, monday), loadTemplate(me, monday)]);
    expect((await getToday(me, monday)).blocks).toHaveLength(4);
  });

  it("holds four blocks and never adds the same one twice", async () => {
    const input = { type: "other" as const, label: "Call", plannedMinutes: 10, nextAction: "", taskId: null, idempotencyKey: crypto.randomUUID() };
    await getToday(me, monday);
    await expect(addBlock(me, input, monday)).rejects.toThrow("4 blocks at most");
    await removeBlock(me, (await block("jobs")).id);
    const [first, second] = [await addBlock(me, input, monday), await addBlock(me, input, monday)];
    expect(second.id).toBe(first.id);
  });

  it("shows hard deadlines within three days only", async () => {
    const task = (title: string, hardDeadline: string | null, extra = {}) => ({ ownerEmail: me, title, hardDeadline, ...extra });
    await db.insert(tasks).values([task("late", "2026-01-04"), task("today", "2026-01-05"), task("third", "2026-01-08"), task("fourth", "2026-01-09"), task("closed", "2026-01-06", { status: "done" }), task("soft", null, { softDeadline: "2026-01-06" })]);
    expect((await getToday(me, monday)).deadlines.map((item) => item.title)).toEqual(["today", "third"]);
  });

  it("saves a new order", async () => {
    const ids = (await getToday(me, monday)).blocks.map((item) => item.id).reverse();
    await reorderBlocks(me, ids, monday);
    expect((await getToday(me, monday)).blocks.map((item) => item.id)).toEqual(ids);
  });
});

describe("timer", () => {
  it("survives a refresh, and pauses don't count", async () => {
    const { id } = await block("learning");
    await startBlock(me, id, at("2026-01-05T09:00:00"));
    // A refresh or another device only has what the server returns.
    const reloaded = (await getToday(me, at("2026-01-05T09:20:00"))).blocks[0];
    expect(reloaded).toMatchObject({ status: "running", runningSince: at("2026-01-05T09:00:00") });
    await pauseBlock(me, id, undefined, at("2026-01-05T09:30:00"));
    await startBlock(me, id, at("2026-01-05T11:00:00"));
    expect(await finish(id, at("2026-01-05T12:00:00"))).toMatchObject({ status: "done", actualMinutes: 90, startedAt: at("2026-01-05T09:00:00"), finishedAt: at("2026-01-05T12:00:00") });
  });

  it("runs one block at a time", async () => {
    const [first, second] = (await getToday(me, monday)).blocks;
    await startBlock(me, first.id, monday);
    await expect(startBlock(me, second.id, monday)).rejects.toThrow("Stage work is still running");
    await pauseBlock(me, first.id, undefined, monday);
    await startBlock(me, second.id, monday);
    await expect(db.update(dayBlocks).set({ status: "running", runningSince: monday }).where(eq(dayBlocks.id, first.id))).rejects.toThrow();
  });

  it("asks for the real finish time after four hours", async () => {
    const { id } = await block("learning");
    await startBlock(me, id, monday);
    await expect(finish(id, at("2026-01-05T13:00:01"))).rejects.toThrow("over 4 hours");
    await expect(finish(id, at("2026-01-05T20:00:00"), { at: at("2026-01-05T08:00:00") })).rejects.toThrow("before the block started");
    expect((await finish(id, at("2026-01-05T20:00:00"), { at: at("2026-01-05T11:00:00") })).actualMinutes).toBe(120);
  });

  it("brings back a block left running overnight", async () => {
    const { id } = await block("learning");
    await startBlock(me, id, monday);
    const tuesday = at("2026-01-06T09:00:00");
    const today = await getToday(me, tuesday);
    expect(today.leftover?.id).toBe(id);
    await expect(startBlock(me, today.blocks[0].id, tuesday)).rejects.toThrow("still running");
  });

  it("rings once across devices", async () => {
    const { id } = await block("learning");
    await startBlock(me, id, monday);
    expect(await Promise.all([claimAlert(me, id), claimAlert(me, id)])).toEqual([true, false]);
  });
});

describe("proof", () => {
  it("can't be bypassed", async () => {
    const { id } = await block("learning");
    await expect(db.update(dayBlocks).set({ status: "done", proof: " " }).where(eq(dayBlocks.id, id))).rejects.toThrow();
  });

  it("asks for minutes when the timer never ran", async () => {
    const { id } = await block("jobs");
    await expect(finish(id, monday)).rejects.toThrow("How many minutes");
    expect((await finish(id, monday, { minutes: 45 })).actualMinutes).toBe(45);
  });

  it("pre-fills the next action for the same type and label", async () => {
    await finish((await block("learning")).id, monday, { minutes: 60, nextAction: "Read chapter 4" });
    expect((await block("learning", at("2026-01-06T09:00:00"))).nextAction).toBe("");
    expect((await block("learning", at("2026-01-07T09:00:00"))).nextAction).toBe("Read chapter 4");
  });

  it("lets a block be skipped and brought back", async () => {
    const { id } = await block("jobs");
    await skipBlock(me, id, "tired", monday);
    expect((await block("jobs"))).toMatchObject({ status: "skipped", skipReason: "tired" });
    await restoreBlock(me, id, monday);
    expect((await block("jobs")).status).toBe("planned");
  });
});

describe("bad day", () => {
  it("swaps today for two short blocks and keeps the originals", async () => {
    await getToday(me, monday);
    await Promise.all([startBadDay(me, monday), startBadDay(me, monday)]);
    const today = await getToday(me, monday);
    expect(today.blocks.map((item) => item.type)).toEqual(["leetcode", "jobs"]);
    expect(today.blocks.reduce((sum, item) => sum + item.plannedMinutes, 0)).toBe(45);
    expect((await db.select().from(dayBlocks)).filter((item) => item.skipReason === "bad day" && item.status === "skipped")).toHaveLength(4);
  });

  it("undoes exactly, keeping time already on the clock", async () => {
    const before = await getToday(me, monday);
    await startBlock(me, before.blocks[0].id, monday);
    await startBadDay(me, at("2026-01-05T09:30:00"));
    await undoBadDay(me, at("2026-01-05T10:00:00"));
    const after = await getToday(me, monday);
    expect(after.blocks.map((item) => item.id)).toEqual(before.blocks.map((item) => item.id));
    expect(after.blocks[0]).toMatchObject({ status: "planned", accumulatedSeconds: 1800 });
    expect(await db.select().from(dayBlocks)).toHaveLength(4);
  });

  it("never throws away finished work when undone", async () => {
    await getToday(me, monday);
    await startBadDay(me, monday);
    await finish((await block("jobs")).id, monday, { minutes: 15, proof: "Acme" });
    await undoBadDay(me, monday);
    const { blocks } = await getToday(me, monday);
    expect(blocks.map((item) => [item.type, item.status])).toEqual([["learning", "planned"], ["leetcode", "planned"], ["jobs", "done"], ["paid_work", "planned"]]);
  });
});

describe("days off", () => {
  it("clears a range and gives the days back", async () => {
    await getToday(me, monday);
    await setDaysOff(me, "2026-01-05", "2026-01-07", true);
    expect(await getToday(me, monday)).toMatchObject({ dayOff: true, blocks: [] });
    expect((await getToday(me, at("2026-01-06T09:00:00"))).blocks).toHaveLength(0);
    expect(await upcomingDaysOff(me, monday)).toEqual([{ from: "2026-01-05", to: "2026-01-07" }]);
    await setDaysOff(me, "2026-01-05", "2026-01-07", false);
    expect((await getToday(me, monday)).blocks).toHaveLength(4);
    expect((await getToday(me, at("2026-01-06T09:00:00"))).blocks).toHaveLength(4);
  });
});

describe("LeetCode redo", () => {
  const link = "https://leetcode.com/problems/two-sum/";
  const solve = async (day: string, solvedAlone: boolean, proof = link) => {
    const now = at(`${day}T09:00:00`);
    await finish((await block("leetcode", now)).id, now, { minutes: 40, proof, leetcode: { solvedAlone, pattern: "" } });
  };

  it("comes back after 3 days, then 10, then stops once solved alone", async () => {
    await solve("2026-01-05", false);
    expect((await block("leetcode", at("2026-01-07T09:00:00"))).redoId).toBeNull();
    expect(await block("leetcode", at("2026-01-08T09:00:00"))).toMatchObject({ nextAction: "Redo: Two Sum", redoLink: link });
    await solve("2026-01-08", false, `${link}description/?tab=x`);
    expect((await block("leetcode", at("2026-01-16T09:00:00"))).redoId).toBeNull();
    expect((await block("leetcode", at("2026-01-19T09:00:00"))).nextAction).toBe("Redo: Two Sum");
    await solve("2026-01-19", true);
    expect((await db.select().from(leetcodeAttempts)).map((attempt) => attempt.redoOn)).toEqual([null, null, null]);
  });

  it("never returns when solved alone first time", async () => {
    await solve("2026-01-05", true);
    expect((await db.select().from(leetcodeAttempts))[0]).toMatchObject({ problem: "Two Sum", solvedAlone: true, redoOn: null });
  });
});
