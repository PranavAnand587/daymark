import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// A chainable stand-in for drizzle: select(...).from(...).where(...).limit(1) and update(...).set(...).where(...).
vi.mock("@/db", () => {
  const chain: Record<string, unknown> = {};
  for (const name of ["select", "from", "where", "update", "set"]) chain[name] = () => chain;
  chain.limit = async () => [{ status: "connected", encryptedRefreshToken: "enc" }];
  chain.then = (resolve: (value: unknown) => void) => resolve(undefined);
  return { db: chain };
});
vi.mock("@/lib/env", () => ({ env: { AUTH_GOOGLE_ID: "id", AUTH_GOOGLE_SECRET: "secret" } }));
vi.mock("@/lib/crypto", () => ({ decryptToken: () => "refresh" }));
vi.mock("@/db/settings", () => ({ getSettingsRow: async () => ({ selectedCalendarIds: [] }) }));

import { getGoogleCalendars, getGoogleEvents } from "@/lib/google";

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
let calls: string[] = [];

beforeEach(() => {
  calls = [];
  vi.stubGlobal("fetch", vi.fn(async (input: URL | string) => {
    const url = String(input);
    calls.push(url.includes("oauth2") ? "token" : url.includes("calendarList") ? "calendarList" : "events");
    if (url.includes("oauth2")) return json({ access_token: "token", expires_in: 3600 });
    if (url.includes("calendarList")) return json({ items: [{ id: "me@example.com", summary: "Me", primary: true, backgroundColor: "#123456" }] });
    return json({ items: [] });
  }));
});
afterEach(() => vi.unstubAllGlobals());

describe("Google Calendar call budget", () => {
  it("reuses the calendar list and token across event loads", async () => {
    const range = ["2026-12-07T00:00:00Z", "2026-12-14T00:00:00Z"] as const;
    await getGoogleEvents("a@example.com", ...range);
    await getGoogleEvents("a@example.com", ...range);
    await getGoogleEvents("a@example.com", ...range);
    expect(calls).toEqual(["token", "calendarList", "events", "events", "events"]);
  });

  it("keeps each user's calendar list separate", async () => {
    await getGoogleCalendars("b@example.com");
    await getGoogleCalendars("c@example.com");
    expect(calls.filter((call) => call === "calendarList")).toHaveLength(2);
  });

  it("asks Google again when fresh is requested", async () => {
    await getGoogleCalendars("d@example.com");
    await getGoogleCalendars("d@example.com", { fresh: true });
    expect(calls.filter((call) => call === "calendarList")).toHaveLength(2);
  });
});
