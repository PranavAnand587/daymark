import { describe, expect, it } from "vitest";
import { calculateProjectProgress } from "@/lib/progress";

describe("project progress", () => {
  it("counts nested task rows supplied for a project and excludes cancelled tasks", () => {
    expect(calculateProjectProgress([
      { status: "done" },
      { status: "next" },
      { status: "waiting" },
      { status: "cancelled" },
    ])).toEqual({ done: 1, total: 3, open: 2, percent: 33 });
  });

  it("returns zero progress for an empty project", () => {
    expect(calculateProjectProgress([])).toEqual({ done: 0, total: 0, open: 0, percent: 0 });
  });
});
