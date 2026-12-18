import { describe, expect, it } from "vitest";
import { nextOccurrence } from "@/lib/recurrence";

describe("nextOccurrence", () => {
  it("steps each rule forward", () => {
    expect(nextOccurrence("2025-12-17", "daily")).toBe("2025-12-18");
    expect(nextOccurrence("2025-12-17", "weekly")).toBe("2025-12-24");
    expect(nextOccurrence("2025-12-17", "monthly")).toBe("2026-01-17");
    expect(nextOccurrence("2025-12-17", "yearly")).toBe("2026-12-17");
  });

  it("skips weekends for weekdays", () => {
    expect(nextOccurrence("2025-12-19", "weekdays")).toBe("2025-12-22"); // Fri → Mon
    expect(nextOccurrence("2025-12-20", "weekdays")).toBe("2025-12-22"); // Sat → Mon
  });

  it("clamps month ends", () => {
    expect(nextOccurrence("2026-01-31", "monthly")).toBe("2026-02-28");
  });
});
