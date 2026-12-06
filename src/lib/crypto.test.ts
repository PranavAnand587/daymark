import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env", () => ({ env: { TOKEN_ENCRYPTION_KEY: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=" } }));

import { decryptToken, encryptToken } from "@/lib/crypto";

describe("Google token encryption", () => {
  it("round-trips a refresh token", () => {
    const encrypted = encryptToken("refresh-token-value");
    expect(encrypted).not.toContain("refresh-token-value");
    expect(decryptToken(encrypted)).toBe("refresh-token-value");
  });

  it("rejects tampered ciphertext", () => {
    const [iv, tag, ciphertext] = encryptToken("refresh-token-value").split(":");
    const replacement = ciphertext[0] === "A" ? "B" : "A";
    expect(() => decryptToken(`${iv}:${tag}:${replacement}${ciphertext.slice(1)}`)).toThrow();
  });
});
