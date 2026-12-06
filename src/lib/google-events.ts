export interface GoogleEventInput {
  id: string;
  calendarId: string;
  calendarName?: string;
  calendarColor: string;
  summary?: string;
  start?: { date?: string; dateTime?: string };
  end?: { date?: string; dateTime?: string };
  htmlLink?: string;
  location?: string;
  status?: string;
  attendees?: { self?: boolean; responseStatus?: string }[];
}

export interface NormalizedGoogleEvent {
  id: string;
  calendarId: string;
  calendarName: string;
  calendarColor: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  htmlLink: string | null;
  location: string | null;
  status: "confirmed" | "tentative" | "cancelled";
}

export function normalizeGoogleEvent(event: GoogleEventInput): NormalizedGoogleEvent | null {
  if (event.status === "cancelled" || event.attendees?.some((attendee) => attendee.self && attendee.responseStatus === "declined")) return null;
  const startDate = event.start?.date;
  const endDate = event.end?.date;
  const start = startDate ?? event.start?.dateTime;
  const end = endDate ?? event.end?.dateTime;
  if (!start || !end) return null;
  return {
    id: `${event.calendarId}:${event.id}`,
    calendarId: event.calendarId,
    calendarName: event.calendarName ?? event.calendarId,
    calendarColor: event.calendarColor,
    title: event.summary?.trim() || "Untitled event",
    start,
    end,
    allDay: Boolean(startDate),
    htmlLink: event.htmlLink ?? null,
    location: event.location ?? null,
    status: event.status === "tentative" ? "tentative" : "confirmed",
  };
}
