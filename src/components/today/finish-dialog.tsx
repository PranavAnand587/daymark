"use client";

import { type FormEvent, useState } from "react";
import { DateTime } from "luxon";
import { ApplicationForm } from "@/components/application-form";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useBlockAction, useServerNow, type DayBlock } from "@/hooks/use-today";
import { isStale, proofPrompts, typeLabels } from "@/lib/blocks";

const inputFormat = "yyyy-MM-dd'T'HH:mm";

/** A forgotten timer most likely stopped when the plan said it would. */
function likelyFinish(block: DayBlock, now: number) {
  const remaining = Math.max(1, block.plannedMinutes * 60 - block.accumulatedSeconds);
  return DateTime.min(DateTime.fromISO(block.runningSince!).plus({ seconds: remaining }), DateTime.fromMillis(now)).toFormat(inputFormat);
}

export function FinishDialog({ block, clockOffset, onClose }: { block: DayBlock; clockOffset: number; onClose: () => void }) {
  const action = useBlockAction();
  // The timer keeps running while this is open, so it can pass four hours before the form is sent.
  const now = useServerNow(clockOffset, Boolean(block.runningSince));
  const stale = Boolean(block.runningSince) && isStale(new Date(block.runningSince!), new Date(now));
  const [proof, setProof] = useState(block.redoLink ?? "");
  const [nextAction, setNextAction] = useState("");
  const [pickedFinish, setPickedFinish] = useState<string | null>(null);
  const finishedAt = pickedFinish ?? (stale ? likelyFinish(block, now) : "");
  const [minutes, setMinutes] = useState(String(block.plannedMinutes));
  const [solvedAlone, setSolvedAlone] = useState<boolean | null>(null);
  const [pattern, setPattern] = useState("");
  const [askApplication, setAskApplication] = useState(false);
  const name = block.label || typeLabels[block.type];
  const ready = proof.trim() && (block.type !== "leetcode" || solvedAlone !== null);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!ready || action.isPending) return;
    // The picker has no seconds, so a finish in the starting minute would otherwise land before the start.
    const at = stale ? new Date(Math.max(Date.parse(finishedAt), Date.parse(block.runningSince!))).toISOString() : undefined;
    action.mutate({
      id: block.id, action: "finish", proof, nextAction, at,
      minutes: block.startedAt ? undefined : Number(minutes),
      leetcode: block.type === "leetcode" ? { solvedAlone: solvedAlone!, pattern } : undefined,
    }, { onSuccess: () => block.type === "jobs" ? setAskApplication(true) : onClose() });
  }

  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}><DialogContent aria-describedby="finish-description">
    {askApplication ? <>
      <DialogTitle className="dialog-title">Add the application?</DialogTitle>
      <DialogDescription id="finish-description" className="dialog-description">The block is done. This saves {proof} to your applications.</DialogDescription>
      <ApplicationForm initial={{ company: proof.trim().slice(0, 120), status: "applied" }} onDone={onClose} cancelLabel="Not now" />
    </> : <>
      <DialogTitle className="dialog-title">Finish {name}</DialogTitle>
      <DialogDescription id="finish-description" className="dialog-description">One line or a link is enough.</DialogDescription>
      <form className="form-grid" onSubmit={submit}>
        <label className="wide">{proofPrompts[block.type]}<input value={proof} onChange={(event) => setProof(event.target.value)} maxLength={block.type === "leetcode" ? 480 : 500} autoFocus required /></label>
        {block.type === "leetcode" && <>
          <fieldset className="choice wide"><legend>Solved alone?</legend>
            {([["Yes", true], ["No", false]] as const).map(([label, value]) => <label key={label}><input type="radio" name="solved-alone" checked={solvedAlone === value} onChange={() => setSolvedAlone(value)} />{label}</label>)}
          </fieldset>
          <label className="wide">Pattern (optional)<input value={pattern} onChange={(event) => setPattern(event.target.value)} maxLength={60} placeholder="Two pointers" /></label>
        </>}
        {stale && <label className="wide">This ran for over 4 hours. When did you really finish?<input type="datetime-local" value={finishedAt} max={DateTime.fromMillis(now).toFormat(inputFormat)} min={DateTime.fromISO(block.runningSince!).toFormat(inputFormat)} onChange={(event) => setPickedFinish(event.target.value)} required /></label>}
        {!block.startedAt && <label className="wide">Minutes spent<input type="number" inputMode="numeric" min={1} max={1440} value={minutes} onChange={(event) => setMinutes(event.target.value)} required /></label>}
        <label className="wide">Next action for {name} (optional)<input value={nextAction} onChange={(event) => setNextAction(event.target.value)} maxLength={300} placeholder="What to start with next time" /></label>
        <div className="dialog-actions wide"><button type="button" className="secondary-button" onClick={onClose}>Not yet</button><button className="primary-button" disabled={!ready || action.isPending}>{action.isPending ? "Saving…" : "Mark done"}</button></div>
      </form>
    </>}
  </DialogContent></Dialog>;
}
