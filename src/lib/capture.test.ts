import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { parseCapture } from "@/lib/capture";

// Wednesday 17 Dec 2025, 10:00 in Kolkata.
const now = DateTime.fromISO("2025-12-17T10:00", { zone: "Asia/Kolkata" });
const projects = [{ id: "p-flat", name: "Flat" }, { id: "p-side", name: "Side Project" }];
const parse = (text: string, ignore: Parameters<typeof parseCapture>[1]["ignore"] = []) => parseCapture(text, { now, projects, ignore });

describe("parseCapture", () => {
  it("leaves plain text alone", () => {
    expect(parse("Buy 2 apples")).toMatchObject({ title: "Buy 2 apples", date: null, time: null, priority: null, projectId: null });
  });

  it("reads a weekday and a time", () => {
    expect(parse("Dentist fri 3pm")).toMatchObject({ title: "Dentist", date: "2025-12-19", time: "15:00" });
  });

  it("treats today's weekday as today", () => {
    expect(parse("Standup wed 9:30am")).toMatchObject({ title: "Standup", date: "2025-12-17", time: "09:30" });
  });

  it("reads priority, project and a hard deadline", () => {
    expect(parse("Pay rent by fri !high #Flat")).toMatchObject({ title: "Pay rent", date: "2025-12-19", dateKind: "hard", priority: "high", projectId: "p-flat" });
  });

  it("matches multi-word projects and keeps unknown hashtags", () => {
    expect(parse("Ship it #sideproject").projectId).toBe("p-side");
    expect(parse("Read about #rust")).toMatchObject({ title: "Read about #rust", projectId: null });
  });

  it("reads estimates", () => {
    expect(parse("Write report ~90m").estimateMinutes).toBe(90);
    expect(parse("Write report ~1h30m").estimateMinutes).toBe(90);
    expect(parse("Write report ~1.5h")).toMatchObject({ title: "Write report", estimateMinutes: 90 });
  });

  it("reads time ranges", () => {
    expect(parse("Workshop tomorrow 2-3:30pm")).toMatchObject({ title: "Workshop", date: "2025-12-18", time: "14:00", durationMinutes: 90 });
    expect(parse("Brunch sat 11-1pm")).toMatchObject({ date: "2025-12-20", time: "11:00", durationMinutes: 120 });
  });

  it("puts a time with no date on its next occurrence", () => {
    expect(parse("Call bank 9am")).toMatchObject({ date: "2025-12-18", time: "09:00" });
    expect(parse("Call bank 4pm")).toMatchObject({ date: "2025-12-17", time: "16:00" });
    expect(parse("Call bank at 3")).toMatchObject({ time: "15:00" });
  });

  it("reads month-day dates, rolling past ones into next year", () => {
    expect(parse("Renew passport jan 5").date).toBe("2026-01-05");
    expect(parse("Party 25th dec").date).toBe("2025-12-25");
    expect(parse("Old thing dec 1").date).toBe("2026-12-01");
  });

  it("reads relative dates", () => {
    expect(parse("Follow up in 3 days").date).toBe("2025-12-20");
    expect(parse("Review in 2 weeks").date).toBe("2025-12-31");
    expect(parse("Send it tomorrow").date).toBe("2025-12-18");
  });

  it("reads repeat rules and anchors them", () => {
    expect(parse("Gym every mon 7am")).toMatchObject({ title: "Gym", recurrence: "weekly", date: "2025-12-22", time: "07:00" });
    expect(parse("Water plants daily")).toMatchObject({ title: "Water plants", recurrence: "daily", date: "2025-12-17" });
    expect(parse("Timesheet every weekday").recurrence).toBe("weekdays");
  });

  it("keeps ignored fields in the title", () => {
    expect(parse("Prepare monday deck", ["date"])).toMatchObject({ title: "Prepare monday deck", date: null });
  });
});
