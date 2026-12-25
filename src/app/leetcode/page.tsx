"use client";

import { type FormEvent, useState } from "react";
import { Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/task/confirm-dialog";
import { EmptyState } from "@/components/task/empty-state";
import { ErrorState } from "@/components/task/error-state";
import { Skeleton } from "@/components/task/skeleton";
import { useAddAttempt, useAttempts, useDeleteAttempt, type Attempt } from "@/hooks/use-review";
import { formatDay } from "@/lib/blocks";

export default function LeetCodePage() {
  const query = useAttempts();
  const add = useAddAttempt();
  const remove = useDeleteAttempt();
  const [problem, setProblem] = useState("");
  const [pattern, setPattern] = useState("");
  const [solvedAlone, setSolvedAlone] = useState<boolean | null>(null);
  const [deleting, setDeleting] = useState<Attempt | null>(null);
  const attempts = query.data?.attempts ?? [];
  const due = attempts.filter((item) => item.redoOn).sort((a, b) => a.redoOn!.localeCompare(b.redoOn!));

  function submit(event: FormEvent) {
    event.preventDefault();
    if (solvedAlone === null) return;
    add.mutate({ problem, pattern, solvedAlone, idempotencyKey: crypto.randomUUID() }, { onSuccess: () => { setProblem(""); setPattern(""); setSolvedAlone(null); } });
  }
  const row = (item: Attempt, note: string) => <li key={item.id}><span className="row-main">{item.link ? <a href={item.link} target="_blank" rel="noreferrer">{item.problem}</a> : item.problem}<small>{[item.pattern, note].filter(Boolean).join(" · ")}</small></span>
    <button className="icon-button danger-icon-button" aria-label={`Delete ${item.problem}`} onClick={() => setDeleting(item)}><Trash2 size={15} /></button></li>;

  return <>
    <header className="page-header"><h1 className="page-title">LeetCode</h1></header>
    <main className="page-content day-page">
      <form className="form-grid leetcode-add" onSubmit={submit}>
        <label>Problem or link<input value={problem} onChange={(event) => setProblem(event.target.value)} maxLength={500} required /></label>
        <label>Pattern (optional)<input value={pattern} onChange={(event) => setPattern(event.target.value)} maxLength={60} /></label>
        <fieldset className="choice"><legend>Solved alone?</legend>{([["Yes", true], ["No", false]] as const).map(([label, value]) => <label key={label}><input type="radio" name="solved-alone" checked={solvedAlone === value} onChange={() => setSolvedAlone(value)} />{label}</label>)}</fieldset>
        <button className="secondary-button" disabled={!problem.trim() || solvedAlone === null || add.isPending}>{add.isPending ? "Saving…" : "Log problem"}</button>
      </form>
      {query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : !query.data ? <Skeleton rows={5} /> : !attempts.length ? <EmptyState title="No problems yet." description="Finishing a LeetCode block logs one here." /> : <>
        {Boolean(due.length) && <section><h2>Coming back</h2><ul className="plain-list">{due.map((item) => row(item, `redo ${formatDay(item.redoOn!)}`))}</ul></section>}
        <section><h2>Solved</h2><ul className="plain-list">{attempts.map((item) => row(item, `${formatDay(item.date)}, ${item.solvedAlone ? "alone" : "with help"}`))}</ul></section>
      </>}
    </main>
    <ConfirmDialog open={Boolean(deleting)} onOpenChange={(open) => { if (!open) setDeleting(null); }} title={`Delete ${deleting?.problem ?? ""}?`} description={`This removes one attempt${deleting?.redoOn ? " and stops the problem coming back" : ""}. This can’t be undone.`} confirmLabel={remove.isPending ? "Deleting…" : "Delete"} onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })} />
  </>;
}
