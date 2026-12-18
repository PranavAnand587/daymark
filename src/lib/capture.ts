import { DateTime } from "luxon";
import type { Recurrence } from "@/lib/recurrence";

export type CaptureField = "date" | "time" | "priority" | "project" | "estimate" | "recurrence";
type Priority = "low" | "medium" | "high" | "urgent";

export interface ParsedCapture {
  title: string;
  /** yyyy-mm-dd in the user's zone. */
  date: string | null;
  /** "by fri" / "due fri" make it a hard deadline; a bare date is soft. Ignored when there is a time. */
  dateKind: "soft" | "hard";
  /** HH:mm, 24h. */
  time: string | null;
  /** From a time range like 2-3:30pm. */
  durationMinutes: number | null;
  priority: Priority | null;
  projectId: string | null;
  estimateMinutes: number | null;
  recurrence: Recurrence | null;
}

const weekdays = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const weekdayPattern = "(mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)";
const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const monthPattern = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const priorities: Record<string, Priority> = { urgent: "urgent", high: "high", medium: "medium", med: "medium", low: "low", "1": "urgent", "2": "high", "3": "medium", "4": "low" };
const normalizeName = (value: string) => value.toLocaleLowerCase().replace(/[\s_-]+/g, "");

/**
 * Reads dates, times, priority, project, estimate and repeat rules out of a quick-capture line, e.g.
 * "Dentist fri 3pm", "Pay rent by fri !high #Flat", "Write report ~90m", "Gym every mon 7am".
 * Anything it can't place stays in the title. `ignore` turns a field off so its words stay in the title.
 */
export function parseCapture(input: string, { now, projects = [], ignore = [] }: { now: DateTime; projects?: { id: string; name: string }[]; ignore?: CaptureField[] }): ParsedCapture {
  let text = ` ${input} `;
  const skip = new Set(ignore);
  const result: ParsedCapture = { title: "", date: null, dateKind: "soft", time: null, durationMinutes: null, priority: null, projectId: null, estimateMinutes: null, recurrence: null };
  const today = now.startOf("day");
  const take = (pattern: RegExp, field: CaptureField, apply: (match: RegExpMatchArray) => boolean | void) => {
    if (skip.has(field)) return;
    const match = text.match(pattern);
    if (!match || apply(match) === false) return;
    text = text.replace(match[0], " ");
  };

  take(/\s!(urgent|high|medium|med|low|[1-4])(?=\s)/i, "priority", (m) => { result.priority = priorities[m[1].toLowerCase()]; });

  take(/\s#([\p{L}\p{N}_-]+)(?=\s)/u, "project", (m) => {
    const wanted = normalizeName(m[1]);
    const project = projects.find((item) => normalizeName(item.name) === wanted) ?? projects.find((item) => normalizeName(item.name).startsWith(wanted));
    if (!project) return false;
    result.projectId = project.id;
  });

  take(/\s~(\d+(?:\.\d+)?)\s*(h|hr|hrs|hours?|m|min|mins|minutes?)?(?:\s*(\d+)\s*(?:m|min|mins))?(?=\s)/i, "estimate", (m) => {
    const value = Number(m[1]);
    const unit = (m[2] ?? "m").toLowerCase();
    const minutes = unit.startsWith("h") ? value * 60 + Number(m[3] ?? 0) : value;
    if (!(minutes > 0 && minutes <= 24 * 60)) return false;
    result.estimateMinutes = Math.round(minutes);
  });

  take(new RegExp(`\\s(?:every\\s+(day|weekday|week|month|year|${weekdayPattern})|(daily|weekdays|weekly|monthly|yearly))(?=\\s)`, "i"), "recurrence", (m) => {
    const word = (m[1] ?? m[3]).toLowerCase();
    const rule: Record<string, Recurrence> = { day: "daily", daily: "daily", weekday: "weekdays", weekdays: "weekdays", week: "weekly", weekly: "weekly", month: "monthly", monthly: "monthly", year: "yearly", yearly: "yearly" };
    result.recurrence = rule[word] ?? "weekly";
    if (!rule[word] && !skip.has("date")) result.date = nextWeekday(today, word).toISODate();
  });

  // Time ranges first ("2-3:30pm"), then single times ("3pm", "15:30", "at 9", "noon").
  take(/\s(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*[-–]\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)(?=\s)/i, "time", (m) => {
    const end = toMinutes(Number(m[4]), Number(m[5] ?? 0), m[6]);
    let start = toMinutes(Number(m[1]), Number(m[2] ?? 0), m[3] ?? m[6]);
    if (start === null || end === null) return false;
    if (start >= end && !m[3]) start = toMinutes(Number(m[1]), Number(m[2] ?? 0), "am");
    if (start === null || start >= end) return false;
    result.time = formatTime(start);
    result.durationMinutes = end - start;
  });
  if (!result.time) take(/\s(?:at\s+)?(?:(\d{1,2})(?::(\d{2}))?\s*(am|pm)|(\d{1,2}):(\d{2})|(noon|midnight))(?=\s)/i, "time", (m) => {
    const minutes = m[6] ? (m[6].toLowerCase() === "noon" ? 720 : 0) : m[3] ? toMinutes(Number(m[1]), Number(m[2] ?? 0), m[3]) : toMinutes(Number(m[4]), Number(m[5]), undefined);
    if (minutes === null) return false;
    result.time = formatTime(minutes);
  });
  if (!result.time) take(/\sat\s+(\d{1,2})(?=\s)/i, "time", (m) => {
    const hour = Number(m[1]);
    if (hour > 23) return false;
    // "at 3" means the afternoon; "at 9" the morning.
    result.time = formatTime((hour >= 1 && hour <= 7 ? hour + 12 : hour) * 60);
  });

  if (!result.date) {
    const prefix = "(?:(by|due|on)\\s+)?";
    const setDate = (date: DateTime, kindWord?: string) => {
      result.date = date.toISODate();
      if (kindWord && kindWord.toLowerCase() !== "on") result.dateKind = "hard";
    };
    take(new RegExp(`\\s${prefix}(today|tod|tonight|tomorrow|tmrw?)(?=\\s)`, "i"), "date", (m) => setDate(m[2].toLowerCase().startsWith("to") && !m[2].toLowerCase().startsWith("tom") ? today : today.plus({ days: 1 }), m[1]));
    if (!result.date) take(new RegExp(`\\s${prefix}in\\s+(\\d{1,3})\\s+(days?|weeks?)(?=\\s)`, "i"), "date", (m) => setDate(today.plus(m[3].toLowerCase().startsWith("w") ? { weeks: Number(m[2]) } : { days: Number(m[2]) }), m[1]));
    if (!result.date) take(new RegExp(`\\s${prefix}(?:next\\s+)?${weekdayPattern}(?=\\s)`, "i"), "date", (m) => setDate(nextWeekday(today, m[2]), m[1]));
    if (!result.date) take(new RegExp(`\\s${prefix}(?:${monthPattern}\\s+(\\d{1,2})(?:st|nd|rd|th)?|(\\d{1,2})(?:st|nd|rd|th)?\\s+${monthPattern})(?=\\s)`, "i"), "date", (m) => {
      const month = months.indexOf((m[2] ?? m[5]).slice(0, 3).toLowerCase()) + 1;
      const day = Number(m[3] ?? m[4]);
      let date = DateTime.fromObject({ year: today.year, month, day }, { zone: today.zone });
      if (!date.isValid) return false;
      if (date < today) date = date.plus({ years: 1 });
      setDate(date, m[1]);
    });
  }

  // A time with no date means the next time that clock time comes round.
  if (result.time && !result.date) {
    const [hour, minute] = result.time.split(":").map(Number);
    const at = today.set({ hour, minute });
    result.date = (at > now ? at : at.plus({ days: 1 })).toISODate();
  }
  if (result.recurrence && !result.date) result.date = today.toISODate();

  result.title = text.replace(/\s+/g, " ").trim();
  return result;
}

function nextWeekday(today: DateTime, word: string) {
  const target = weekdays.indexOf(word.slice(0, 3).toLowerCase()) + 1;
  return today.plus({ days: (target - today.weekday + 7) % 7 });
}

function toMinutes(hour: number, minute: number, meridiem: string | undefined): number | null {
  if (minute > 59) return null;
  if (meridiem) {
    if (hour < 1 || hour > 12) return null;
    const pm = meridiem.toLowerCase() === "pm";
    return ((hour % 12) + (pm ? 12 : 0)) * 60 + minute;
  }
  return hour > 23 ? null : hour * 60 + minute;
}

const formatTime = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
