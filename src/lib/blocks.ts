import { DateTime } from "luxon";

export const blockTypes = ["learning", "leetcode", "jobs", "paid_work", "project", "other"] as const;
export type BlockType = (typeof blockTypes)[number];
export const blockStatuses = ["planned", "running", "done", "skipped"] as const;
export type BlockStatus = (typeof blockStatuses)[number];
export const applicationStatuses = ["to_apply", "applied", "interview", "offer", "rejected"] as const;
export type ApplicationStatus = (typeof applicationStatuses)[number];

export const typeLabels: Record<BlockType, string> = { learning: "Learning", leetcode: "LeetCode", jobs: "Jobs", paid_work: "Paid work", project: "Project", other: "Other" };
export const proofPrompts: Record<BlockType, string> = {
  learning: "What can you now explain?",
  leetcode: "Problem link, and did you solve it alone?",
  jobs: "Which company?",
  paid_work: "What exists now that didn’t before?",
  project: "What exists now that didn’t before?",
  other: "What did you do?",
};
export const applicationStatusLabels: Record<ApplicationStatus, string> = { to_apply: "To apply", applied: "Applied", interview: "Interview", offer: "Offer", rejected: "Rejected" };

export const MAX_BLOCKS = 4;
export const WEEKLY_REVIEW = "Weekly review";
export const BAD_DAY = "bad day";
export const DAY_OFF = "day off";
/** A block that a bad day, since undone, left behind. */
export const REPLACED = "replaced";
/** Blocks the app set aside itself. They never show on Today and never count against a week. */
export const setAsideReasons = [BAD_DAY, DAY_OFF, REPLACED];
export const isSetAside = (block: { skipReason: string | null }) => setAsideReasons.includes(block.skipReason ?? "");

export interface TemplateBlock { type: BlockType; label: string; minutes: number }
/** Keys are ISO weekdays: "1" is Monday, "7" is Sunday. */
export type WeekTemplate = Record<"1" | "2" | "3" | "4" | "5" | "6" | "7", TemplateBlock[]>;

const weekday = (learning: string): TemplateBlock[] => [
  { type: "learning", label: learning, minutes: 120 },
  { type: "leetcode", label: "", minutes: 60 },
  { type: "jobs", label: "", minutes: 90 },
  { type: "paid_work", label: "", minutes: 90 },
];
export const defaultTemplate: WeekTemplate = {
  1: weekday("Stage work"), 2: weekday("Maths"), 3: weekday("Stage work"), 4: weekday("Maths"), 5: weekday("Stage work"),
  6: [{ type: "project", label: "", minutes: 180 }],
  7: [{ type: "other", label: WEEKLY_REVIEW, minutes: 20 }],
};

/** Today's blocks and the week view always use this zone, whatever the calendar is set to. */
export const DAY_ZONE = "Asia/Kolkata";
const DAY_STARTS_AT_HOUR = 4;

/** The day a moment belongs to: it changes at 04:00, so 1 am on Tuesday is still Monday. */
export function dayOf(moment: Date) {
  return DateTime.fromJSDate(moment, { zone: DAY_ZONE }).minus({ hours: DAY_STARTS_AT_HOUR }).toISODate()!;
}
export const addDays = (date: string, days: number) => DateTime.fromISO(date, { zone: "utc" }).plus({ days }).toISODate()!;
export const isoWeekday = (date: string) => DateTime.fromISO(date, { zone: "utc" }).weekday;
export const weekStartOf = (date: string) => addDays(date, 1 - isoWeekday(date));
export const isSunday = (date: string) => isoWeekday(date) === 7;
export const formatDay = (date: string, format = "ccc d LLL") => DateTime.fromISO(date, { zone: "utc" }).toFormat(format);

/** Past this, a running block was probably forgotten, so finishing it asks for the real time. */
export const STALE_AFTER_MS = 4 * 60 * 60 * 1000;
export const isStale = (runningSince: Date, now: Date) => now.getTime() - runningSince.getTime() > STALE_AFTER_MS;

export function elapsedSeconds(block: { accumulatedSeconds: number; runningSince: Date | string | null }, now: number) {
  const since = block.runningSince ? new Date(block.runningSince).getTime() : now;
  return block.accumulatedSeconds + Math.max(0, Math.floor((now - since) / 1000));
}

/** Not solved alone: back in 3 days, then 10 days after each redo until it's solved alone. */
export function redoDate(date: string, solvedAlone: boolean, isRedo: boolean) {
  return solvedAlone ? null : addDays(date, isRedo ? 10 : 3);
}

/** Two links to the same problem match, whatever tab or query string they were copied with. */
export function problemKey(problem: string, link: string | null) {
  const slug = link?.match(/leetcode\.(?:com|cn)\/problems\/([\w-]+)/i)?.[1];
  return (slug ?? problem).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** "https://leetcode.com/problems/two-sum/" → Two Sum + link; plain text stays the name. */
export function parseProblem(text: string): { problem: string; link: string | null } {
  const link = text.match(/https?:\/\/\S+/i)?.[0] ?? null;
  const rest = (link ? text.replace(link, "") : text).trim();
  const slug = link?.match(/\/problems\/([\w-]+)/i)?.[1];
  const fromSlug = slug?.split("-").map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
  return { problem: (rest || fromSlug || link || "").slice(0, 200), link };
}
