import { describe, expect, it } from "vitest";
import { taskCreateSchema, taskPatchSchema, timeBlockCreateSchema, timeBlockListQuerySchema } from "@/lib/validation";

describe("request schemas", () => {
  it("rejects empty task titles and malformed idempotency keys", () => {
    expect(taskCreateSchema.safeParse({ title: "  ", idempotencyKey: "not-a-uuid" }).success).toBe(false);
    expect(taskCreateSchema.safeParse({ title: "Write", idempotencyKey: "not-a-uuid" }).success).toBe(false);
  });

  it("rejects invalid dates, invalid durations, and empty task patches", () => {
    expect(taskCreateSchema.safeParse({ title: "Write", idempotencyKey: "c80c12c3-b8dd-4f3a-9913-956a07abfcf4", hardDeadline: "tomorrow" }).success).toBe(false);
    expect(taskCreateSchema.safeParse({ title: "Write", idempotencyKey: "c80c12c3-b8dd-4f3a-9913-956a07abfcf4", estimatedMinutes: 0 }).success).toBe(false);
    expect(taskPatchSchema.safeParse({}).success).toBe(false);
  });

  it("rejects time blocks with reversed times and invalid ranges", () => {
    const idempotencyKey = "c80c12c3-b8dd-4f3a-9913-956a07abfcf4";
    expect(timeBlockCreateSchema.safeParse({ title: "Focus", startAt: "2026-12-02T10:00:00+05:30", endAt: "2026-12-02T09:00:00+05:30", idempotencyKey }).success).toBe(false);
    expect(timeBlockListQuerySchema.safeParse({ start: "2026-12-02T10:00:00+05:30", end: "2026-12-02T10:00:00+05:30" }).success).toBe(false);
  });
});
