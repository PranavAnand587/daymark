import { addDays, blockTypes, formatDay, isSetAside, typeLabels, type BlockStatus, type BlockType } from "@/lib/blocks";

export interface WeekBlock { date: string; type: BlockType; label: string; plannedMinutes: number; status: BlockStatus; actualMinutes: number | null; proof: string | null; skipReason: string | null; badDay: boolean }
export interface WeekDay { date: string; dayOff: boolean; badDay: boolean }
export interface WeekInput {
  weekStart: string;
  blocks: WeekBlock[];
  days: WeekDay[];
  attempts: { date: string; solvedAlone: boolean }[];
  applications: { appliedDate: string | null }[];
}

const inWeek = (date: string | null, weekStart: string) => Boolean(date && date >= weekStart && date < addDays(weekStart, 7));

function minutesByType(blocks: WeekBlock[], weekStart: string) {
  const counted = blocks.filter((block) => inWeek(block.date, weekStart) && !isSetAside(block));
  return Object.fromEntries(blockTypes.map((type) => {
    const mine = counted.filter((block) => block.type === type);
    return [type, {
      planned: mine.reduce((sum, block) => sum + block.plannedMinutes, 0),
      done: mine.reduce((sum, block) => sum + (block.status === "done" ? block.actualMinutes ?? 0 : 0), 0),
    }];
  })) as Record<BlockType, { planned: number; done: number }>;
}

function dayResult(day: WeekDay | undefined, blocks: WeekBlock[]) {
  if (!day) return "Not opened";
  if (day.dayOff) return "Day off";
  // On a bad day the two short blocks are the whole day.
  const counted = blocks.filter((block) => day.badDay ? block.badDay : !isSetAside(block));
  const done = counted.filter((block) => block.status === "done").length;
  if (!counted.length) return "Nothing planned";
  return done === counted.length ? "Full day" : `${done} of ${counted.length} done`;
}

export function summarizeWeek({ weekStart, blocks, days, attempts, applications }: WeekInput) {
  const thisWeek = minutesByType(blocks, weekStart);
  const lastWeek = minutesByType(blocks, addDays(weekStart, -7));
  const solved = attempts.filter((attempt) => inWeek(attempt.date, weekStart));
  return {
    weekStart,
    minutes: blockTypes.map((type) => ({ type, thisWeek: thisWeek[type], lastWeek: lastWeek[type] })).filter((row) => row.thisWeek.planned || row.thisWeek.done || row.lastWeek.planned || row.lastWeek.done),
    days: Array.from({ length: 7 }, (_, index) => addDays(weekStart, index)).map((date) => ({ date, result: dayResult(days.find((day) => day.date === date), blocks.filter((block) => block.date === date)) })),
    proof: blocks.filter((block) => inWeek(block.date, weekStart) && block.status === "done").map((block) => ({ date: block.date, name: block.label || typeLabels[block.type], text: block.proof ?? "" })),
    applicationsSent: applications.filter((application) => inWeek(application.appliedDate, weekStart)).length,
    problemsSolved: solved.length,
    solvedAlone: solved.filter((attempt) => attempt.solvedAlone).length,
    daysOff: days.filter((day) => day.dayOff && inWeek(day.date, weekStart)).length,
  };
}
export type WeekSummary = ReturnType<typeof summarizeWeek>;

export function weekMarkdown(week: WeekSummary, gotInTheWay: string) {
  const lines = [
    `# Week of ${formatDay(week.weekStart, "d LLLL yyyy")}`, "",
    "## Minutes", "",
    ...(week.minutes.length ? [
      "| Type | Planned | Done | Planned last week | Done last week |",
      "| --- | ---: | ---: | ---: | ---: |",
      ...week.minutes.map((row) => `| ${typeLabels[row.type]} | ${row.thisWeek.planned} | ${row.thisWeek.done} | ${row.lastWeek.planned} | ${row.lastWeek.done} |`),
    ] : ["No blocks yet."]), "",
    "## Days", "",
    ...week.days.map((day) => `- ${formatDay(day.date)}: ${day.result}`), "",
    "## Proof", "",
    ...(week.proof.length ? week.proof.map((entry) => `- ${formatDay(entry.date)}, ${entry.name}: ${entry.text}`) : ["Nothing finished yet."]), "",
    "## Totals", "",
    `- Applications sent: ${week.applicationsSent}`,
    `- Problems solved: ${week.problemsSolved} (${week.solvedAlone} alone)`,
    `- Days off: ${week.daysOff}`, "",
    "## What got in the way?", "",
    gotInTheWay.trim() || "Nothing noted.", "",
  ];
  return lines.join("\n");
}
