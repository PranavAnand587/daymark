import { DateTime } from "luxon";

export interface DigestTask { title: string; hardDeadline: string | null; softDeadline: string | null }
export interface DigestItem { title: string; start: string; end: string; source: "daymark" | "google"; allDay?: boolean }

const escape = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

/** The morning email: today's schedule (Daymark blocks + Google events), overdue, due today, and hard deadlines tomorrow. */
export function buildDigest({ today, timezone, timeFormat, tasks, schedule, appUrl }: {
  today: string;
  timezone: string;
  timeFormat: "12h" | "24h";
  tasks: DigestTask[];
  schedule: DigestItem[];
  appUrl: string;
}) {
  const tomorrow = DateTime.fromISO(today).plus({ days: 1 }).toISODate()!;
  const deadline = (task: DigestTask) => task.hardDeadline ?? task.softDeadline;
  const overdue = tasks.filter((task) => deadline(task)! < today);
  const dueToday = tasks.filter((task) => task.hardDeadline === today || (!task.hardDeadline && task.softDeadline === today));
  const hardTomorrow = tasks.filter((task) => task.hardDeadline === tomorrow);
  const format = timeFormat === "24h" ? "HH:mm" : "h:mm a";
  const items = [...schedule].sort((a, b) => Number(!a.allDay) - Number(!b.allDay) || a.start.localeCompare(b.start));
  const when = (item: DigestItem) => item.allDay ? "All day" : `${DateTime.fromISO(item.start).setZone(timezone).toFormat(format)}–${DateTime.fromISO(item.end).setZone(timezone).toFormat(format)}`;

  const counts = [dueToday.length && `${dueToday.length} due today`, overdue.length && `${overdue.length} overdue`, items.length && `${items.length} on the calendar`].filter(Boolean);
  const subject = `${DateTime.fromISO(today).toFormat("cccc d LLL")}: ${counts.length ? counts.join(", ") : "a clear day"}`;
  const sections: [string, string[]][] = [
    ["Today’s schedule", items.map((item) => `${when(item)} · ${item.title}${item.source === "google" ? " (Google)" : ""}`)],
    ["Overdue", overdue.map((task) => `${task.title} · was due ${DateTime.fromISO(deadline(task)!).toFormat("ccc d LLL")}${task.hardDeadline ? " (hard)" : ""}`)],
    ["Due today", dueToday.map((task) => `${task.title}${task.hardDeadline ? " (hard)" : ""}`)],
    ["Hard deadlines tomorrow", hardTomorrow.map((task) => task.title)],
  ];
  const filled = sections.filter(([, lines]) => lines.length);

  const text = [subject, "", ...(filled.length ? filled.flatMap(([heading, lines]) => [heading, ...lines.map((line) => `- ${line}`), ""]) : ["Nothing scheduled or due. Enjoy it.", ""]), `Open Daymark: ${appUrl}`].join("\n");
  const html = `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:560px;color:#1c1b19;line-height:1.5">
<h1 style="font-size:18px;font-weight:600;margin:0 0 16px">${escape(subject)}</h1>
${filled.length ? filled.map(([heading, lines]) => `<h2 style="font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:#6f6c66;margin:20px 0 6px">${escape(heading)}</h2><ul style="margin:0;padding-left:18px">${lines.map((line) => `<li>${escape(line)}</li>`).join("")}</ul>`).join("\n") : "<p>Nothing scheduled or due. Enjoy it.</p>"}
<p style="margin-top:24px"><a href="${escape(appUrl)}" style="color:#4f7666">Open Daymark</a></p>
</div>`;
  return { subject, text, html };
}
