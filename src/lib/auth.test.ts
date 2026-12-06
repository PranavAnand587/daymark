import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../auth", () => ({ auth: vi.fn() }));

import { auth } from "../../auth";
import { requireOwner } from "@/lib/auth";

const mockedAuth = auth as unknown as ReturnType<typeof vi.fn>;

describe("requireOwner", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    process.env.ALLOWED_EMAIL = "owner@example.com";
  });

  it("rejects a missing session with 401", async () => {
    mockedAuth.mockResolvedValue(null);
    const result = await requireOwner();
    expect(result.response?.status).toBe(401);
    await expect(result.response?.json()).resolves.toEqual({ error: "Unauthorized" });
  });

  it("rejects an email outside the allowlist with 401", async () => {
    mockedAuth.mockResolvedValue({ user: { email: "other@example.com" }, expires: "2099-01-01" } as never);
    const result = await requireOwner();
    expect(result.response?.status).toBe(401);
  });
});
