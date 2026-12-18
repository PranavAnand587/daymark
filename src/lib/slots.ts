import { DateTime } from "luxon";

export interface Busy { start: number; end: number }

export interface SlotOptions {
  /** Earliest possible start (rounded up to the next 15 minutes). */
  from: DateTime;
  durationMinutes: number;
  zone: string;
  /** Working window, local hours. */
  dayStartHour?: number;
  dayEndHour?: number;
  /** How many days ahead to look, including the first. */
  days?: number;
}

/** The first gap of `durationMinutes` inside working hours that overlaps nothing in `busy`. Times are epoch ms. */
export function findSlot(busy: Busy[], { from, durationMinutes, zone, dayStartHour = 9, dayEndHour = 21, days = 14 }: SlotOptions): { start: DateTime; end: DateTime } | null {
  const sorted = [...busy].sort((a, b) => a.start - b.start);
  const duration = durationMinutes * 60_000;
  let cursor = roundUpToQuarter(from.setZone(zone));
  for (let day = 0; day < days; day += 1) {
    const date = cursor.plus({ days: day }).startOf("day");
    const windowStart = date.set({ hour: dayStartHour });
    const windowEnd = date.set({ hour: dayEndHour });
    let start = day === 0 && cursor > windowStart ? cursor : windowStart;
    for (const item of sorted) {
      if (item.end <= start.toMillis()) continue;
      if (item.start >= start.toMillis() + duration) break;
      start = roundUpToQuarter(DateTime.fromMillis(item.end, { zone }));
    }
    if (start.toMillis() + duration <= windowEnd.toMillis()) return { start, end: start.plus({ milliseconds: duration }) };
    if (day === 0) cursor = cursor.startOf("day");
  }
  return null;
}

function roundUpToQuarter(time: DateTime) {
  const floored = time.startOf("minute").set({ minute: Math.floor(time.minute / 15) * 15 });
  return floored < time ? floored.plus({ minutes: 15 }) : floored;
}
