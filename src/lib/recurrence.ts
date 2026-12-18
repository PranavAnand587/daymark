import { DateTime } from "luxon";

export const recurrenceRules = ["daily", "weekdays", "weekly", "monthly", "yearly"] as const;
export type Recurrence = (typeof recurrenceRules)[number];

export const recurrenceLabels: Record<Recurrence, string> = {
  daily: "Every day",
  weekdays: "Every weekday",
  weekly: "Every week",
  monthly: "Every month",
  yearly: "Every year",
};

/** The next date after `date` (ISO yyyy-mm-dd) for a repeat rule. Month ends clamp (Jan 31 → Feb 28). */
export function nextOccurrence(date: string, rule: Recurrence): string {
  const current = DateTime.fromISO(date, { zone: "utc" });
  if (!current.isValid) throw new RangeError(`Invalid date: ${date}`);
  let next: DateTime;
  switch (rule) {
    case "daily": next = current.plus({ days: 1 }); break;
    case "weekdays": {
      next = current.plus({ days: 1 });
      while (next.weekday > 5) next = next.plus({ days: 1 });
      break;
    }
    case "weekly": next = current.plus({ weeks: 1 }); break;
    case "monthly": next = current.plus({ months: 1 }); break;
    case "yearly": next = current.plus({ years: 1 }); break;
  }
  return next.toISODate()!;
}
