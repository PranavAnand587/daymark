import { describe, expect, it } from "vitest";
import { buildDigest } from "@/lib/digest";

const base = { today: "2025-12-17", timezone: "Asia/Kolkata", timeFormat: "12h" as const, appUrl: "https://daymark.example" };

describe("buildDigest", () => {
  it("lists schedule, overdue, due today and hard deadlines tomorrow", () => {
    const digest = buildDigest({
      ...base,
      tasks: [
        { title: "Old report", hardDeadline: "2025-12-15", softDeadline: null },
        { title: "Pay rent", hardDeadline: "2025-12-17", softDeadline: null },
        { title: "Draft post", hardDeadline: null, softDeadline: "2025-12-17" },
        { title: "Visa form", hardDeadline: "2025-12-18", softDeadline: null },
      ],
      schedule: [
        { title: "Write", start: "2025-12-17T05:30:00Z", end: "2025-12-17T06:30:00Z", source: "daymark" },
        { title: "Standup", start: "2025-12-17T04:00:00Z", end: "2025-12-17T04:15:00Z", source: "google" },
      ],
    });
    expect(digest.subject).toBe("Wednesday 17 Dec: 2 due today, 1 overdue, 2 on the calendar");
    expect(digest.text).toContain("9:30 AM–9:45 AM · Standup (Google)");
    expect(digest.text.indexOf("Standup")).toBeLessThan(digest.text.indexOf("Write"));
    expect(digest.text).toContain("Old report · was due Mon 15 Dec (hard)");
    expect(digest.text).toContain("Pay rent (hard)");
    expect(digest.text).toContain("Hard deadlines tomorrow\n- Visa form");
  });

  it("escapes titles in the HTML", () => {
    const digest = buildDigest({ ...base, tasks: [{ title: "<script>x</script>", hardDeadline: "2025-12-17", softDeadline: null }], schedule: [] });
    expect(digest.html).not.toContain("<script>");
    expect(digest.html).toContain("&lt;script&gt;");
  });

  it("says when the day is clear", () => {
    expect(buildDigest({ ...base, tasks: [], schedule: [] }).subject).toBe("Wednesday 17 Dec: a clear day");
  });
});
