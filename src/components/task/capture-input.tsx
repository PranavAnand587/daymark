"use client";

import { type FormEvent, useState } from "react";
import { DateTime } from "luxon";
import { CalendarDays, Clock3, Flag, Folder, Repeat, Timer, X } from "lucide-react";
import type { CaptureField } from "@/lib/capture";
import { recurrenceLabels } from "@/lib/recurrence";
import { useProjects } from "@/hooks/use-projects";
import { useSettings } from "@/hooks/use-settings";
import { useCaptureParser, useCaptureTask } from "@/hooks/use-schedule";

/**
 * One line that understands "Dentist fri 3pm", "Pay rent by fri !high #Flat", "Report ~90m", "Gym every mon 7am".
 * Shows what it picked up as chips; clicking a chip keeps those words in the title instead.
 */
export function CaptureInput({ onCreated, autoFocus = false, placeholder = "Add a task — try “Dentist fri 3pm”", className = "" }: {
  onCreated?: () => void;
  autoFocus?: boolean;
  placeholder?: string;
  className?: string;
}) {
  const [text, setText] = useState("");
  const [ignore, setIgnore] = useState<CaptureField[]>([]);
  const [hardOverride, setHardOverride] = useState<boolean | null>(null);
  const projects = useProjects();
  const settings = useSettings();
  const parse = useCaptureParser();
  const create = useCaptureTask();
  const activeProjects = (projects.data?.projects ?? []).filter((project) => project.status !== "archived");
  const parsed = parse(text, activeProjects, ignore);
  const dateKind = hardOverride === null ? parsed.dateKind : hardOverride ? "hard" : "soft";
  const project = activeProjects.find((item) => item.id === parsed.projectId);
  const timeFormat = settings.data?.settings.timeFormat === "24h" ? "HH:mm" : "h:mm a";
  const off = (field: CaptureField) => setIgnore((value) => [...value, field]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!parsed.title || create.isPending) return;
    create.mutate({ ...parsed, dateKind }, { onSuccess: () => {
      setText(""); setIgnore([]); setHardOverride(null);
      onCreated?.();
    } });
  }

  const chip = (field: CaptureField, icon: React.ReactNode, label: string, extra?: React.ReactNode) => <span className="capture-chip" key={field}>
    {icon}{label}{extra}<button type="button" aria-label={`Keep “${label}” in the title`} title="Keep these words in the title" onClick={() => off(field)}><X size={11} /></button>
  </span>;

  return <form className={`capture-input ${className}`} onSubmit={submit}>
    <input value={text} onChange={(event) => { setText(event.target.value); if (!event.target.value) { setIgnore([]); setHardOverride(null); } }} placeholder={placeholder} aria-label="New task" autoFocus={autoFocus} autoComplete="off" maxLength={500} />
    {text.trim() && <div className="capture-preview" aria-live="polite">
      {parsed.date && chip("date", parsed.time ? <CalendarDays size={12} /> : <Flag size={12} fill={dateKind === "hard" ? "currentColor" : "none"} />,
        DateTime.fromISO(parsed.date).toFormat("ccc d LLL"),
        !parsed.time && <button type="button" className="capture-kind" onClick={() => setHardOverride(dateKind !== "hard")} title="Switch between a hard deadline and a soft target">{dateKind === "hard" ? "hard" : "soft"}</button>)}
      {parsed.time && chip("time", <Clock3 size={12} />, `${DateTime.fromISO(`2000-01-01T${parsed.time}`).toFormat(timeFormat)}${parsed.durationMinutes ? ` · ${parsed.durationMinutes}m` : ""}`)}
      {parsed.recurrence && chip("recurrence", <Repeat size={12} />, recurrenceLabels[parsed.recurrence])}
      {project && chip("project", <Folder size={12} />, project.name)}
      {parsed.priority && chip("priority", <Flag size={12} />, parsed.priority[0].toUpperCase() + parsed.priority.slice(1))}
      {parsed.estimateMinutes && chip("estimate", <Timer size={12} />, `${parsed.estimateMinutes}m`)}
      {parsed.time && <span className="capture-hint">Goes on your calendar</span>}
    </div>}
  </form>;
}
