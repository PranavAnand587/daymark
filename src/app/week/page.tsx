"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Copy } from "lucide-react";
import { toast } from "sonner";
import { ErrorState } from "@/components/task/error-state";
import { Skeleton } from "@/components/task/skeleton";
import { Proof } from "@/components/today/block-item";
import { useParking, useSaveWeekNote, useWeek } from "@/hooks/use-review";
import { useDay } from "@/hooks/use-today";
import { addDays, formatDay, typeLabels, weekStartOf } from "@/lib/blocks";
import { weekMarkdown, type WeekSummary } from "@/lib/week";

export default function WeekPage() {
  const day = useDay();
  const [chosen, setChosen] = useState("");
  const current = day && weekStartOf(day);
  const start = chosen || current;
  const query = useWeek(start);
  return <>
    <header className="page-header">
      <h1 className="page-title">Week {start && <small>{formatDay(start, "d LLL")} to {formatDay(addDays(start, 6), "d LLL")}</small>}</h1>
      <div className="day-tools">
        <button className="icon-button" aria-label="Previous week" disabled={!start} onClick={() => setChosen(addDays(start, -7))}><ChevronLeft size={18} /></button>
        <button className="icon-button" aria-label="Next week" disabled={start === current} onClick={() => setChosen(addDays(start, 7))}><ChevronRight size={18} /></button>
      </div>
    </header>
    <main className="page-content week-page">
      {query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : !query.data ? <Skeleton rows={8} />
        : <WeekBody key={start} week={query.data.week} savedNote={query.data.gotInTheWay} waiting={query.data.waiting} />}
    </main>
  </>;
}

function WeekBody({ week, savedNote, waiting }: { week: WeekSummary; savedNote: string; waiting: { id: string; company: string; role: string; appliedDate: string }[] }) {
  const parking = useParking();
  const save = useSaveWeekNote();
  const [note, setNote] = useState(savedNote);
  const { mutate } = save;
  const saved = useRef(savedNote);
  useEffect(() => {
    if (note === saved.current) return;
    const store = () => { saved.current = note; mutate({ weekStart: week.weekStart, gotInTheWay: note }); };
    const timer = setTimeout(store, 700);
    return () => clearTimeout(timer);
  }, [mutate, note, week.weekStart]);
  // Leaving within that pause must not lose the last words.
  const latest = useRef(note);
  useEffect(() => { latest.current = note; }, [note]);
  useEffect(() => () => { if (latest.current !== saved.current) { saved.current = latest.current; mutate({ weekStart: week.weekStart, gotInTheWay: latest.current }); } }, [mutate, week.weekStart]);

  async function copy() {
    try { await navigator.clipboard.writeText(weekMarkdown(week, note)); toast("Week copied as Markdown."); }
    catch { toast.error("The browser blocked copying. Allow clipboard access and try again."); }
  }

  return <>
    {Boolean(parking.data?.open && parking.data.items.length) && <p className="day-note">The parking lot is open: {parking.data!.items.length} to go through.<Link className="text-button" href="/parking">Open</Link></p>}
    <section><h2>Minutes</h2>
      {week.minutes.length ? <table className="week-table"><thead><tr><th scope="col">Type</th><th scope="col">This week</th><th scope="col">Week before</th></tr></thead>
        <tbody>{week.minutes.map((row) => <tr key={row.type}><th scope="row">{typeLabels[row.type]}</th><td>{row.thisWeek.done} <small>of {row.thisWeek.planned}</small></td><td>{row.lastWeek.done} <small>of {row.lastWeek.planned}</small></td></tr>)}</tbody></table>
        : <p className="muted-copy">No blocks yet.</p>}
    </section>
    <section><h2>Days</h2><ul className="plain-list">{week.days.map((day) => <li key={day.date}><span>{formatDay(day.date)}</span><span className="muted-copy">{day.result}</span></li>)}</ul></section>
    <section><h2>Proof</h2>{week.proof.length ? <ul className="plain-list">{week.proof.map((entry, index) => <li key={index} className="proof-line"><span className="muted-copy">{formatDay(entry.date, "ccc")}, {entry.name}</span><Proof text={entry.text} /></li>)}</ul> : <p className="muted-copy">Finished blocks show up here.</p>}</section>
    <section><h2>Totals</h2><ul className="plain-list">
      <li><span>Applications sent</span><span>{week.applicationsSent}</span></li>
      <li><span>Problems solved</span><span>{week.problemsSolved} <span className="muted-copy">({week.solvedAlone} alone)</span></span></li>
      <li><span>Days off</span><span>{week.daysOff}</span></li>
    </ul></section>
    {Boolean(waiting.length) && <section><h2>No reply, no next action</h2><ul className="plain-list">{waiting.map((item) => <li key={item.id}><Link href={`/jobs?edit=${item.id}`}>{item.company}{item.role && `, ${item.role}`}</Link><span className="muted-copy">applied {formatDay(item.appliedDate, "d LLL")}</span></li>)}</ul></section>}
    <section><label className="week-note"><h2>What got in the way?</h2><textarea value={note} onChange={(event) => setNote(event.target.value)} rows={4} maxLength={5000} /></label>
      <p className="muted-copy" role="status">{save.isPending ? "Saving…" : save.isSuccess ? "Saved" : ""}</p></section>
    <button className="secondary-button week-copy" onClick={() => void copy()}><Copy size={15} />Copy week as Markdown</button>
  </>;
}
