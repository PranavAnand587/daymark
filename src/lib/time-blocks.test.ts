import { describe, expect, it } from "vitest";
import { getDefaultDuration } from "@/lib/time-blocks";

describe("time block default duration", () => {
  it("prefers a positive task estimate and otherwise uses the setting", () => {
    expect(getDefaultDuration(35, 60)).toBe(35);
    expect(getDefaultDuration(null, 45)).toBe(45);
    expect(getDefaultDuration(0, 45)).toBe(45);
  });
});
