import { eq } from "drizzle-orm";
import { db } from "@/db";
import { googleConnection } from "@/db/schema";
import { env } from "@/lib/env";
import { decryptToken } from "@/lib/crypto";
import { getSettingsRow } from "@/db/settings";
import { normalizeGoogleEvent, type GoogleEventInput, type NormalizedGoogleEvent } from "@/lib/google-events";

export class GoogleAuthError extends Error {
  readonly code = "GOOGLE_REAUTH_REQUIRED";
  constructor(message = "Reconnect Google Calendar to continue.") { super(message); this.name = "GoogleAuthError"; }
}

export class GoogleApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); this.name = "GoogleApiError"; }
}

interface TokenCache { accessToken: string; expiresAt: number }
const tokenCache = new Map<string, TokenCache>(); // per user, so one person's token never serves another
// shortcut: per-instance memory, so each cold serverless instance asks Google once; move to the DB if that shows up in quota.
const calendarListCache = new Map<string, { calendars: GoogleCalendarInfo[]; expiresAt: number }>();
const CALENDAR_LIST_TTL_MS = 10 * 60_000;

async function setNeedsReauth(ownerEmail: string) {
  await db.update(googleConnection).set({ status: "needs_reauth", updatedAt: new Date() }).where(eq(googleConnection.ownerEmail, ownerEmail));
  tokenCache.delete(ownerEmail);
  calendarListCache.delete(ownerEmail);
}

export async function getGoogleAccessToken(ownerEmail: string) {
  const cached = tokenCache.get(ownerEmail);
  if (cached && cached.expiresAt > Date.now() + 60_000) return cached.accessToken;
  const [connection] = await db.select().from(googleConnection).where(eq(googleConnection.ownerEmail, ownerEmail)).limit(1);
  if (!connection || connection.status === "needs_reauth") throw new GoogleAuthError();
  let refreshToken: string;
  try { refreshToken = decryptToken(connection.encryptedRefreshToken); }
  catch { await setNeedsReauth(ownerEmail); throw new GoogleAuthError(); }

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env.AUTH_GOOGLE_ID, client_secret: env.AUTH_GOOGLE_SECRET, refresh_token: refreshToken, grant_type: "refresh_token" }),
    cache: "no-store",
  });
  const result = await response.json() as { access_token?: string; expires_in?: number; error?: string };
  if (!response.ok || !result.access_token) {
    if (result.error === "invalid_grant" || response.status === 401) {
      await setNeedsReauth(ownerEmail);
      throw new GoogleAuthError();
    }
    throw new GoogleApiError("Google token refresh failed.", response.status);
  }
  tokenCache.set(ownerEmail, { accessToken: result.access_token, expiresAt: Date.now() + Math.max(60, result.expires_in ?? 3600) * 1000 });
  return result.access_token;
}

async function googleJson<T>(ownerEmail: string, url: URL): Promise<T> {
  let lastStatus = 500;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const accessToken = await getGoogleAccessToken(ownerEmail);
    const response = await fetch(url, { headers: { authorization: `Bearer ${accessToken}` }, cache: "no-store" });
    if (response.ok) return await response.json() as T;
    lastStatus = response.status;
    if (response.status === 401) {
      tokenCache.delete(ownerEmail);
      if (attempt < 2) continue;
      await setNeedsReauth(ownerEmail);
      throw new GoogleAuthError();
    }
    if (![429, 500, 502, 503, 504].includes(response.status) || attempt === 2) {
      throw new GoogleApiError(response.status === 403 ? "Google Calendar access was denied." : "Google Calendar could not load events.", response.status);
    }
    await new Promise((resolve) => setTimeout(resolve, 200 * 2 ** attempt));
  }
  throw new GoogleApiError("Google Calendar could not load events.", lastStatus);
}

interface GoogleCalendarListResponse {
  items?: { id: string; summary: string; primary?: boolean; backgroundColor?: string; colorId?: string; selected?: boolean; accessRole?: string }[];
  nextPageToken?: string;
}

export interface GoogleCalendarInfo {
  id: string;
  summary: string;
  primary: boolean;
  color: string;
  selected: boolean;
  accessRole: string;
}

/** The user's calendar list. Events only need it for names and colors, so they reuse a recent copy; Settings asks for `fresh`. */
export async function getGoogleCalendars(ownerEmail: string, { fresh = false } = {}): Promise<GoogleCalendarInfo[]> {
  const cached = calendarListCache.get(ownerEmail);
  if (!fresh && cached && cached.expiresAt > Date.now()) return cached.calendars;
  const calendars: GoogleCalendarInfo[] = [];
  let pageToken: string | undefined;
  do {
    const url = new URL("https://www.googleapis.com/calendar/v3/users/me/calendarList");
    url.searchParams.set("maxResults", "250");
    url.searchParams.set("fields", "items(id,summary,primary,backgroundColor,selected,accessRole),nextPageToken");
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const result = await googleJson<GoogleCalendarListResponse>(ownerEmail, url);
    calendars.push(...(result.items ?? []).map((calendar) => ({
      id: calendar.id,
      summary: calendar.summary,
      primary: Boolean(calendar.primary),
      color: calendar.backgroundColor ?? "#6F6C66",
      selected: Boolean(calendar.selected),
      accessRole: calendar.accessRole ?? "reader",
    })));
    pageToken = result.nextPageToken;
  } while (pageToken);
  calendarListCache.set(ownerEmail, { calendars, expiresAt: Date.now() + CALENDAR_LIST_TTL_MS });
  return calendars;
}

interface GoogleEventsResponse { items?: GoogleEventInput[] }

export async function getGoogleEvents(ownerEmail: string, start: string, end: string): Promise<NormalizedGoogleEvent[]> {
  const [prefs, calendars] = await Promise.all([getSettingsRow(ownerEmail), getGoogleCalendars(ownerEmail)]);
  const selected = prefs.selectedCalendarIds.length ? prefs.selectedCalendarIds : [calendars.find((calendar) => calendar.primary)?.id ?? "primary"];
  const calendarById = new Map(calendars.map((calendar) => [calendar.id, calendar]));
  const events = await Promise.all(selected.map(async (calendarId) => {
    const url = new URL(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`);
    url.searchParams.set("singleEvents", "true");
    url.searchParams.set("orderBy", "startTime");
    url.searchParams.set("timeMin", start);
    url.searchParams.set("timeMax", end);
    url.searchParams.set("maxResults", "250");
    url.searchParams.set("fields", "items(id,summary,start,end,htmlLink,location,status,attendees(self,responseStatus))");
    const result = await googleJson<GoogleEventsResponse>(ownerEmail, url);
    const calendarColor = calendarById.get(calendarId)?.color ?? "#6F6C66";
    return (result.items ?? []).flatMap((event) => {
      const normalized = normalizeGoogleEvent({ ...event, calendarId, calendarName: calendarById.get(calendarId)?.summary, calendarColor });
      return normalized ? [normalized] : [];
    });
  }));
  await db.update(googleConnection).set({ lastEventFetchAt: new Date(), updatedAt: new Date() }).where(eq(googleConnection.ownerEmail, ownerEmail));
  return events.flat();
}
