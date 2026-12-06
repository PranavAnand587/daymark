import { describe, expect, it } from "vitest";
import { normalizeGoogleEvent } from "@/lib/google-events";

describe("Google event normalization", () => {
  const base = { id: "event-a", calendarId: "primary", calendarColor: "#4285f4" };

  it("keeps all-day dates without timezone conversion", () => {
    expect(normalizeGoogleEvent({ ...base, summary: "Holiday", start: { date: "2026-12-25" }, end: { date: "2026-12-26" } })).toEqual({
      id: "primary:event-a", calendarId: "primary", calendarName: "primary", calendarColor: "#4285f4", title: "Holiday", start: "2026-12-25", end: "2026-12-26", allDay: true, htmlLink: null, location: null, status: "confirmed",
    });
  });

  it("keeps timed event timestamps and location", () => {
    expect(normalizeGoogleEvent({ ...base, summary: "Review", start: { dateTime: "2026-12-02T10:00:00+05:30" }, end: { dateTime: "2026-12-02T10:30:00+05:30" }, location: "Room 3", status: "tentative" })).toMatchObject({ start: "2026-12-02T10:00:00+05:30", end: "2026-12-02T10:30:00+05:30", allDay: false, location: "Room 3", status: "tentative" });
  });

  it("filters cancelled and self-declined events", () => {
    expect(normalizeGoogleEvent({ ...base, start: { dateTime: "2026-12-02T10:00:00Z" }, end: { dateTime: "2026-12-02T11:00:00Z" }, status: "cancelled" })).toBeNull();
    expect(normalizeGoogleEvent({ ...base, start: { dateTime: "2026-12-02T10:00:00Z" }, end: { dateTime: "2026-12-02T11:00:00Z" }, attendees: [{ self: true, responseStatus: "declined" }] })).toBeNull();
  });
});
