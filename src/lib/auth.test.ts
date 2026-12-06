import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../auth", () => ({ auth: vi.fn() }));

import { auth } from "../../auth";
import { requireOwner } from "@/lib/auth";

const mockedAuth = auth as unknown as ReturnType<typeof vi.fn>;

describe("requireOwner", () => {
  beforeEach(() => vi.resetAllMocks());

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

  it("accepts any signed-in user and returns their lowercased email as the owner key", async () => {
    mockedAuth.mockResolvedValue({ user: { email: " Someone@Example.com " }, expires: "2099-01-01" } as never);
    const result = await requireOwner();
    expect(result.response).toBeNull();
    expect(result.email).toBe("someone@example.com");
  });
});
