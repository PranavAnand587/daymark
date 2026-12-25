"use client";

import { type DragEvent, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Check, ExternalLink, GripVertical, MoreHorizontal, Pause, Play } from "lucide-react";
import { BlockDialog, SkipDialog } from "@/components/today/dialogs";
import { FinishDialog } from "@/components/today/finish-dialog";
import { DropdownMenu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";
import { useBlockAction, useRemoveBlock, useSaveBlock, useWorked, type DayBlock } from "@/hooks/use-today";
import { STALE_AFTER_MS, typeLabels, WEEKLY_REVIEW } from "@/lib/blocks";
import { askToNotify } from "@/lib/notify";
import { useUIStore } from "@/stores/ui-store";

export const blockTitle = (block: Pick<DayBlock, "type" | "label">) => block.label ? block.type === "other" ? block.label : `${typeLabels[block.type]}: ${block.label}` : typeLabels[block.type];

function clock(seconds: number) {
  const pad = (value: number) => String(value).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  return `${hours ? `${hours}:` : ""}${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
}

function NextAction({ block, disabled }: { block: DayBlock; disabled: boolean }) {
  const save = useSaveBlock();
  const [draft, setDraft] = useState<string | null>(null);
  function commit() {
    if (draft !== null && draft.trim() !== block.nextAction) save.mutate({ id: block.id, nextAction: draft.trim() });
    setDraft(null);
  }
  return <input className="next-action" aria-label="Next action" value={draft ?? block.nextAction} placeholder="What’s the next action?" maxLength={300} disabled={disabled}
    onChange={(event) => setDraft(event.target.value)} onBlur={commit} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />;
}

export function BlockItem({ block, current, clockOffset, online, canStart, onMove, onDragStart, onDrop }: {
  block: DayBlock;
  current: boolean;
  clockOffset: number;
  online: boolean;
  /** False while another block is running. */
  canStart: boolean;
  onMove?: { up?: () => void; down?: () => void };
  onDragStart?: () => void;
  onDrop?: () => void;
}) {
  const action = useBlockAction();
  const remove = useRemoveBlock();
  const openTask = useUIStore((state) => state.openTask);
  const [dialog, setDialog] = useState<"finish" | "skip" | "edit" | null>(null);
  const [dropTarget, setDropTarget] = useState(false);
  const worked = useWorked(block, clockOffset);
  const running = block.status === "running";
  const open = running || block.status === "planned";
  const paused = block.status === "planned" && block.startedAt;
  const over = Math.floor(worked / 60) - block.plannedMinutes;
  const stale = running && worked * 1000 - block.accumulatedSeconds * 1000 > STALE_AFTER_MS;
  const start = () => { askToNotify(); action.mutate({ id: block.id, action: "start" }); };

  const menu = open && <DropdownMenu>
    <MenuTrigger asChild><button className="icon-button" aria-label={`More for ${blockTitle(block)}`} disabled={!online}><MoreHorizontal size={18} /></button></MenuTrigger>
    <MenuContent>
      {!current && canStart && <MenuItem onSelect={start}>Start now</MenuItem>}
      {!running && !paused && <MenuItem onSelect={() => setDialog("finish")}>Mark done without the timer</MenuItem>}
      {paused && !current && <MenuItem onSelect={() => setDialog("finish")}>Finish</MenuItem>}
      {onMove?.up && <MenuItem onSelect={onMove.up}>Move up</MenuItem>}
      {onMove?.down && <MenuItem onSelect={onMove.down}>Move down</MenuItem>}
      {onMove && <MenuItem onSelect={() => setDialog("edit")}>Edit</MenuItem>}
      <MenuItem onSelect={() => setDialog("skip")}>Skip</MenuItem>
      {!block.startedAt && !block.badDay && <MenuItem onSelect={() => remove.mutate(block.id)}>Remove from today</MenuItem>}
    </MenuContent>
  </DropdownMenu>;
  const dialogs = <>
    {dialog === "finish" && <FinishDialog block={block} clockOffset={clockOffset} onClose={() => setDialog(null)} />}
    {dialog === "skip" && <SkipDialog block={block} onClose={() => setDialog(null)} />}
    {dialog === "edit" && <BlockDialog block={block} onClose={() => setDialog(null)} />}
  </>;

  const dropZone = {
    onDragOver: (event: DragEvent) => { if (onDrop) { event.preventDefault(); setDropTarget(true); } },
    onDragLeave: () => setDropTarget(false),
    onDrop: (event: DragEvent) => { event.preventDefault(); setDropTarget(false); onDrop?.(); },
  };

  if (current) return <li className="block-current" data-running={running} data-drop={dropTarget} {...dropZone}>
    <div className="block-head"><h2>{blockTitle(block)}</h2><span>{block.plannedMinutes} min</span>{menu}</div>
    <NextAction block={block} disabled={!online} />
    {(block.redoLink || block.taskId || block.label === WEEKLY_REVIEW) && <div className="block-links">
      {block.redoLink && <a className="text-button" href={block.redoLink} target="_blank" rel="noreferrer"><ExternalLink size={14} />Open problem</a>}
      {block.taskId && <button className="text-button" onClick={() => openTask(block.taskId!)}>{block.taskTitle}</button>}
      {block.label === WEEKLY_REVIEW && <Link className="text-button" href="/week">Open the week view</Link>}
    </div>}
    {(running || paused) && <p className="block-timer" role="timer" aria-label="Time worked"><strong>{clock(worked)}</strong><span>{stale ? "Still going? Finish will ask when you really stopped." : paused ? "Paused" : over >= 0 ? over ? `${over} min past the plan` : "Planned time reached" : `${-over} min left`}</span></p>}
    <div className="block-actions">
      {running ? <>
        {!stale && <button className="secondary-button" disabled={!online || action.isPending} onClick={() => action.mutate({ id: block.id, action: "pause" })}><Pause size={16} />Pause</button>}
        <button className="primary-button" disabled={!online} onClick={() => setDialog("finish")}><Check size={16} />Finish</button>
      </> : <>
        <button className={paused ? "secondary-button" : "primary-button"} disabled={!online || !canStart || action.isPending} onClick={start}><Play size={16} />{paused ? "Resume" : "Start"}</button>
        {paused && <button className="primary-button" disabled={!online} onClick={() => setDialog("finish")}><Check size={16} />Finish</button>}
      </>}
    </div>
    {dialogs}
  </li>;

  return <li className="block-row" data-status={block.status} data-drop={dropTarget} draggable={Boolean(onDragStart) && online}
    onDragStart={(event) => { event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", block.id); onDragStart?.(); }}
    {...dropZone}>
    {onDragStart && <GripVertical className="block-grip" size={14} aria-hidden="true" />}
    <div className="block-text">
      <span className="block-name">{block.status === "done" && <Check size={14} aria-label="Done" />}{blockTitle(block)}<small>{block.status === "done" ? `${block.actualMinutes} min` : block.status === "skipped" ? `skipped${block.skipReason ? `, ${block.skipReason}` : ""}` : paused ? `paused at ${Math.floor(worked / 60)} of ${block.plannedMinutes} min` : `${block.plannedMinutes} min`}</small></span>
      {block.status === "done" ? <Proof text={block.proof ?? ""} /> : block.status === "planned" && block.nextAction && <span className="block-next">{block.nextAction}</span>}
    </div>
    {onMove && open && <span className="block-move">
      <button className="icon-button" aria-label={`Move ${blockTitle(block)} up`} disabled={!onMove.up || !online} onClick={onMove.up}><ArrowUp size={16} /></button>
      <button className="icon-button" aria-label={`Move ${blockTitle(block)} down`} disabled={!onMove.down || !online} onClick={onMove.down}><ArrowDown size={16} /></button>
    </span>}
    {block.status === "skipped" && <button className="text-button" disabled={!online} onClick={() => action.mutate({ id: block.id, action: "restore" })}>Bring back</button>}
    {menu}{dialogs}
  </li>;
}

/** Proof is free text; only a real web address in it becomes a link. */
export function Proof({ text }: { text: string }) {
  return <span className="block-next">{text.split(/(https?:\/\/\S+)/i).map((part, index) => /^https?:\/\//i.test(part) ? <a key={index} href={part} target="_blank" rel="noreferrer">{part.replace(/^https?:\/\/(www\.)?/i, "")}</a> : part)}</span>;
}
