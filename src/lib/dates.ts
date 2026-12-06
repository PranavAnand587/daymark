import { DateTime } from "luxon";

export type DeadlineGroup = "Overdue" | "Today" | "Tomorrow" | "This week" | "Next week" | "Later";

export interface DeadlineTask {
  hardDeadline: string | null;
  softDeadline: string | null;
}

export function getDeadlineGroup(task: DeadlineTask, today: string, timezone: string, weekStart = 1): { group: DeadlineGroup; kind: "hard" | "soft"; date: string } | null {
  const date = task.hardDeadline ?? task.softDeadline;
  if (!date) return null;
  const kind = task.hardDeadline ? "hard" : "soft";
  const deadline = DateTime.fromISO(date, { zone: timezone }).startOf("day");
  const current = DateTime.fromISO(today, { zone: timezone }).startOf("day");
  if (!deadline.isValid || !current.isValid) throw new RangeError("Deadline and today must be valid ISO dates.");
  if (deadline < current) return { group: "Overdue", kind, date };
  if (deadline.hasSame(current, "day")) return { group: "Today", kind, date };
  if (deadline.hasSame(current.plus({ days: 1 }), "day")) return { group: "Tomorrow", kind, date };
  const offset = ((current.weekday - weekStart + 7) % 7);
  const startOfWeek = current.minus({ days: offset });
  const startOfNextWeek = startOfWeek.plus({ weeks: 1 });
  if (deadline >= current && deadline < startOfNextWeek) return { group: "This week", kind, date };
  if (deadline >= startOfNextWeek && deadline < startOfNextWeek.plus({ weeks: 1 })) return { group: "Next week", kind, date };
  return { group: "Later", kind, date };
}
