import { describe, expect, it } from "vitest";
import { getDeadlineGroup } from "@/lib/dates";

describe("deadline grouping in a fixed timezone", () => {
  const today = "2026-12-02";
  const zone = "Asia/Kolkata";
  const task = (hardDeadline: string | null, softDeadline: string | null = null) => ({ hardDeadline, softDeadline });

  it("groups overdue, today, tomorrow, this week, next week, and later", () => {
    expect(getDeadlineGroup(task("2026-12-01"), today, zone)?.group).toBe("Overdue");
    expect(getDeadlineGroup(task("2026-12-02"), today, zone)?.group).toBe("Today");
    expect(getDeadlineGroup(task("2026-12-03"), today, zone)?.group).toBe("Tomorrow");
    expect(getDeadlineGroup(task("2026-12-06"), today, zone)?.group).toBe("This week");
    expect(getDeadlineGroup(task("2026-12-07"), today, zone)?.group).toBe("Next week");
    expect(getDeadlineGroup(task("2026-12-20"), today, zone)?.group).toBe("Later");
  });

  it("uses hard deadlines first and falls back to soft deadlines", () => {
    expect(getDeadlineGroup(task("2026-12-07", "2026-12-03"), today, zone)).toEqual({ group: "Next week", kind: "hard", date: "2026-12-07" });
    expect(getDeadlineGroup(task(null, "2026-12-03"), today, zone)).toEqual({ group: "Tomorrow", kind: "soft", date: "2026-12-03" });
    expect(getDeadlineGroup(task(null), today, zone)).toBeNull();
  });
});
