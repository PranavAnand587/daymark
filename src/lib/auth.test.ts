import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../auth", () => ({ auth: vi.fn() }));

import { auth } from "../../auth";
import { requireOwner } from "@/lib/auth";

const mockedAuth = auth as unknown as ReturnType<typeof vi.fn>;

describe("requireOwner", () => {
  beforeEach(() => { vi.resetAllMocks(); vi.stubEnv("OWNER_EMAIL", "owner@example.com"); });

  it("rejects a missing session with 401", async () => {
    mockedAuth.mockResolvedValue(null);
    const result = await requireOwner();
    expect(result.response?.status).toBe(401);
    await expect(result.response?.json()).resolves.toEqual({ error: "Unauthorized" });
  });

  it("rejects a session without an email with 401", async () => {
    mockedAuth.mockResolvedValue({ user: {}, expires: "2099-01-01" } as never);
    expect((await requireOwner()).response?.status).toBe(401);
  });

  it("accepts the owner and returns their lowercased email", async () => {
    mockedAuth.mockResolvedValue({ user: { email: " Owner@Example.com " }, expires: "2099-01-01" } as never);
    const result = await requireOwner();
    expect(result.response).toBeNull();
    expect(result.email).toBe("owner@example.com");
  });

  it("rejects a signed-in user who is not the owner", async () => {
    mockedAuth.mockResolvedValue({ user: { email: "someone@example.com" }, expires: "2099-01-01" } as never);
    expect((await requireOwner()).response?.status).toBe(401);
  });
});
