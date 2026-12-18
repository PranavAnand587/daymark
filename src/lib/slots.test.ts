import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { findSlot } from "@/lib/slots";

const zone = "Asia/Kolkata";
const at = (value: string) => DateTime.fromISO(value, { zone });
const busy = (start: string, end: string) => ({ start: at(start).toMillis(), end: at(end).toMillis() });
const slot = (...args: Parameters<typeof findSlot>) => {
  const found = findSlot(...args);
  return found && `${found.start.toFormat("yyyy-MM-dd HH:mm")}-${found.end.toFormat("HH:mm")}`;
};

describe("findSlot", () => {
  it("starts at the next quarter hour", () => {
    expect(slot([], { from: at("2025-12-17T10:07"), durationMinutes: 30, zone })).toBe("2025-12-17 10:15-10:45");
  });

  it("skips past overlapping events", () => {
    const events = [busy("2025-12-17T10:00", "2025-12-17T11:00"), busy("2025-12-17T10:30", "2025-12-17T12:10")];
    expect(slot(events, { from: at("2025-12-17T10:00"), durationMinutes: 60, zone })).toBe("2025-12-17 12:15-13:15");
  });

  it("fits a gap between events", () => {
    const events = [busy("2025-12-17T09:00", "2025-12-17T10:00"), busy("2025-12-17T11:00", "2025-12-17T12:00")];
    expect(slot(events, { from: at("2025-12-17T08:00"), durationMinutes: 60, zone })).toBe("2025-12-17 10:00-11:00");
  });

  it("moves to the next morning when the day is full or over", () => {
    expect(slot([], { from: at("2025-12-17T20:30"), durationMinutes: 60, zone })).toBe("2025-12-18 09:00-10:00");
  });

  it("gives up after the search window", () => {
    expect(slot([busy("2025-12-17T00:00", "2026-01-30T00:00")], { from: at("2025-12-17T09:00"), durationMinutes: 30, zone, days: 3 })).toBeNull();
  });
});
