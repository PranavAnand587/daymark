import { describe, expect, it } from "vitest";
import { applicationCreateSchema } from "@/lib/validation";
import { summarizeWeek, weekMarkdown, type WeekBlock } from "@/lib/week";

const block = (date: string, patch: Partial<WeekBlock> = {}): WeekBlock => ({ date, type: "jobs", label: "", plannedMinutes: 90, status: "done", actualMinutes: 80, proof: "Acme", skipReason: null, badDay: false, ...patch });
const set = { status: "skipped" as const, actualMinutes: null, proof: null };

const week = summarizeWeek({
  weekStart: "2026-01-05",
  blocks: [
    block("2025-12-29", { actualMinutes: 50 }),
    block("2026-01-05"), block("2026-01-05", { ...set, type: "learning", label: "Maths", skipReason: "tired" }),
    block("2026-01-06", { ...set, skipReason: "bad day" }), block("2026-01-06", { plannedMinutes: 15, actualMinutes: 15, badDay: true, proof: "Globex" }),
    block("2026-01-07", { ...set, skipReason: "day off" }),
  ],
  days: [{ date: "2026-01-05", dayOff: false, badDay: false }, { date: "2026-01-06", dayOff: false, badDay: true }, { date: "2026-01-07", dayOff: true, badDay: false }],
  attempts: [{ date: "2026-01-05", solvedAlone: true }, { date: "2026-01-11", solvedAlone: false }, { date: "2026-01-12", solvedAlone: true }],
  applications: [{ appliedDate: "2026-01-05" }, { appliedDate: "2026-01-04" }, { appliedDate: null }],
});

describe("week", () => {
  it("counts minutes without the blocks a bad day or day off set aside", () => {
    expect(week.minutes).toEqual([
      { type: "learning", thisWeek: { planned: 90, done: 0 }, lastWeek: { planned: 0, done: 0 } },
      { type: "jobs", thisWeek: { planned: 105, done: 95 }, lastWeek: { planned: 90, done: 50 } },
    ]);
  });

  it("counts a finished bad day as full and a day off as neither", () => {
    expect(week.days.slice(0, 4).map((day) => day.result)).toEqual(["1 of 2 done", "Full day", "Day off", "Not opened"]);
    expect(week).toMatchObject({ applicationsSent: 1, problemsSolved: 2, solvedAlone: 1, daysOff: 1 });
  });

  it("writes readable Markdown", () => {
    const markdown = weekMarkdown(week, "Slept late");
    expect(markdown).toContain("# Week of 5 January 2026\n");
    expect(markdown).toContain("| Jobs | 105 | 95 | 90 | 50 |");
    expect(markdown).toContain("- Tue 6 Jan, Jobs: Globex");
    expect(markdown).toMatch(/## What got in the way\?\n\nSlept late\n$/);
  });
});

describe("application links", () => {
  const link = (value: string) => applicationCreateSchema.safeParse({ company: "Acme", link: value, idempotencyKey: crypto.randomUUID() });
  it("accepts a bare domain and refuses anything that isn't a web link", () => {
    expect(link("acme.com/jobs").data?.link).toBe("https://acme.com/jobs");
    expect(link("").data?.link).toBeNull();
    expect(link("javascript:alert(1)").success).toBe(false);
  });
});
