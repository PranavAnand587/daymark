"use client";

import { type FormEvent, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useTasks } from "@/hooks/use-tasks";
import { useBlockAction, useDaysOff, useSaveBlock, useSetDaysOff, type BlockFields, type DayBlock } from "@/hooks/use-today";
import { blockTypes, formatDay, typeLabels, type BlockType } from "@/lib/blocks";

export function SkipDialog({ block, onClose }: { block: DayBlock; onClose: () => void }) {
  const action = useBlockAction();
  const [reason, setReason] = useState("");
  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}><DialogContent aria-describedby="skip-description">
    <DialogTitle className="dialog-title">Skip {block.label || typeLabels[block.type]}?</DialogTitle>
    <DialogDescription id="skip-description" className="dialog-description">You can bring it back today.</DialogDescription>
    <form className="form-grid" onSubmit={(event) => { event.preventDefault(); action.mutate({ id: block.id, action: "skip", reason: reason.trim() }); onClose(); }}>
      <label className="wide">Reason, in a word (optional)<input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={40} placeholder="tired" /></label>
      <div className="dialog-actions wide"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button className="primary-button">Skip</button></div>
    </form>
  </DialogContent></Dialog>;
}

export function BlockDialog({ block, onClose }: { block?: DayBlock; onClose: () => void }) {
  const save = useSaveBlock();
  const tasks = useTasks({ view: "all", limit: "100" });
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [fields, setFields] = useState<BlockFields>({ type: block?.type ?? "other", label: block?.label ?? "", plannedMinutes: block?.plannedMinutes ?? 60, nextAction: block?.nextAction ?? "", taskId: block?.taskId ?? null });
  const set = (patch: Partial<BlockFields>) => setFields((current) => ({ ...current, ...patch }));
  const open = (tasks.data?.items ?? []).filter((task) => !["done", "cancelled"].includes(task.status));
  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate({ ...fields, ...(block ? { id: block.id } : { idempotencyKey }) }, { onSuccess: onClose });
  }
  return <Dialog open onOpenChange={(value) => { if (!value) onClose(); }}><DialogContent aria-describedby="block-description">
    <DialogTitle className="dialog-title">{block ? "Edit block" : "Add a block"}</DialogTitle>
    <DialogDescription id="block-description" className="dialog-description">Only today changes. Your weekly template stays as it is.</DialogDescription>
    <form className="form-grid" onSubmit={submit}>
      <label>Type<select value={fields.type} onChange={(event) => set({ type: event.target.value as BlockType })}>{blockTypes.map((type) => <option key={type} value={type}>{typeLabels[type]}</option>)}</select></label>
      <label>Minutes<input type="number" inputMode="numeric" min={1} max={720} value={fields.plannedMinutes || ""} onChange={(event) => set({ plannedMinutes: Number(event.target.value) })} required /></label>
      <label className="wide">Name (optional)<input value={fields.label} onChange={(event) => set({ label: event.target.value })} maxLength={60} placeholder={typeLabels[fields.type]} /></label>
      <label className="wide">Next action<input value={fields.nextAction} onChange={(event) => set({ nextAction: event.target.value })} maxLength={300} placeholder={block ? "" : "Leave empty to use the last one"} /></label>
      <label className="wide">Linked task (optional)<select value={fields.taskId ?? ""} onChange={(event) => set({ taskId: event.target.value || null })}>
        <option value="">None</option>
        {block?.taskId && !open.some((task) => task.id === block.taskId) && <option value={block.taskId}>{block.taskTitle}</option>}
        {open.map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}
      </select></label>
      <div className="dialog-actions wide"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button className="primary-button" disabled={save.isPending}>{save.isPending ? "Saving…" : block ? "Save" : "Add block"}</button></div>
    </form>
  </DialogContent></Dialog>;
}

export const formatRange = ({ from, to }: { from: string; to: string }) => from === to ? formatDay(from) : `${formatDay(from)} to ${formatDay(to)}`;

export function DaysOffDialog({ today, onClose }: { today: string; onClose: () => void }) {
  const daysOff = useDaysOff();
  const setDaysOff = useSetDaysOff();
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}><DialogContent aria-describedby="off-description">
    <DialogTitle className="dialog-title">Days off</DialogTitle>
    <DialogDescription id="off-description" className="dialog-description">Clears those days. They never count against a week.</DialogDescription>
    <form className="form-grid" onSubmit={(event) => { event.preventDefault(); setDaysOff.mutate({ from, to, off: true }, { onSuccess: onClose }); }}>
      <label>First day<input type="date" value={from} onChange={(event) => { setFrom(event.target.value); if (event.target.value > to) setTo(event.target.value); }} required /></label>
      <label>Last day<input type="date" value={to} min={from} onChange={(event) => setTo(event.target.value)} required /></label>
      {Boolean(daysOff.data?.ranges.length) && <ul className="plain-list wide">{daysOff.data!.ranges.map((range) => <li key={range.from}><span>{formatRange(range)}</span><button type="button" className="text-button" disabled={setDaysOff.isPending} onClick={() => setDaysOff.mutate({ ...range, off: false })}>Remove</button></li>)}</ul>}
      <div className="dialog-actions wide"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button className="primary-button" disabled={setDaysOff.isPending}>{setDaysOff.isPending ? "Saving…" : "Take off"}</button></div>
    </form>
  </DialogContent></Dialog>;
}
