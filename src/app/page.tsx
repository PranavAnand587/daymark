"use client";

import { useState, useSyncExternalStore } from "react";
import { CloudRain, MoreHorizontal, Plus } from "lucide-react";
import { EmptyState } from "@/components/task/empty-state";
import { ErrorState } from "@/components/task/error-state";
import { Skeleton } from "@/components/task/skeleton";
import { BlockItem } from "@/components/today/block-item";
import { BlockDialog, DaysOffDialog } from "@/components/today/dialogs";
import { DropdownMenu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";
import { useReorderBlocks, useToday, useTodayAction, type Today } from "@/hooks/use-today";
import { addDays, formatDay, MAX_BLOCKS } from "@/lib/blocks";
import { getNetworkSnapshot, subscribeNetwork } from "@/lib/network";
import { useUIStore } from "@/stores/ui-store";

function Deadlines({ today }: { today: Today }) {
  const openTask = useUIStore((state) => state.openTask);
  if (!today.deadlines.length) return null;
  const when = (date: string) => date === today.date ? "today" : date === addDays(today.date, 1) ? "tomorrow" : formatDay(date, "ccc");
  return <p className="day-deadlines">Due: {today.deadlines.map((task, index) => <span key={task.id}>{index > 0 && ", "}<button onClick={() => openTask(task.id)}>{task.title}</button> {when(task.date)}</span>)}</p>;
}

export default function TodayPage() {
  const query = useToday();
  const act = useTodayAction();
  const reorder = useReorderBlocks();
  const online = useSyncExternalStore(subscribeNetwork, getNetworkSnapshot, () => true);
  const [dialog, setDialog] = useState<"add" | "off" | null>(null);
  const [dragged, setDragged] = useState<string | null>(null);
  const today = query.data;

  if (!today) return <><header className="page-header"><h1 className="page-title">Today</h1></header><main className="page-content day-page">
    {!online ? <EmptyState title="You’re offline." description="Today hasn’t been opened on this device yet. Reconnect to load it." /> : query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : <Skeleton rows={4} />}
  </main></>;

  const { blocks, leftover } = today;
  const running = blocks.find((block) => block.status === "running") ?? leftover;
  const planned = blocks.filter((block) => block.status === "planned");
  const current = leftover ? null : running ?? planned.find((block) => block.startedAt) ?? planned[0];
  const canStart = !running;
  const ids = blocks.map((block) => block.id);

  function move(id: string, to: number) {
    const next = ids.filter((item) => item !== id);
    next.splice(to, 0, id);
    reorder.mutate(next);
  }

  return <>
    <header className="page-header">
      <h1 className="page-title">Today <small>{formatDay(today.date, "cccc d LLLL")}</small></h1>
      <div className="day-tools">
        {!today.badDay && !today.dayOff && <button className="secondary-button" disabled={!online || act.isPending} onClick={() => act.mutate("bad_day")}><CloudRain size={15} />Bad day</button>}
        <DropdownMenu>
          <MenuTrigger asChild><button className="icon-button" aria-label="Day options" disabled={!online}><MoreHorizontal size={18} /></button></MenuTrigger>
          <MenuContent>
            {!today.badDay && !today.dayOff && blocks.length < MAX_BLOCKS && <MenuItem onSelect={() => setDialog("add")}>Add a block</MenuItem>}
            <MenuItem onSelect={() => setDialog("off")}>Days off…</MenuItem>
          </MenuContent>
        </DropdownMenu>
      </div>
    </header>
    <main className="page-content day-page">
      <Deadlines today={today} />
      {today.badDay && <div className="day-note"><span>Bad day. One problem and one application, 45 minutes. That counts as a full day.</span><button className="text-button" disabled={!online || act.isPending} onClick={() => act.mutate("undo_bad_day")}>Undo</button></div>}
      {leftover && <section><p className="day-note">Still running from {formatDay(leftover.date, "cccc")}. Finish or skip it to start today.</p><ol className="day-list"><BlockItem block={leftover} current clockOffset={today.clockOffset} online={online} canStart={false} /></ol></section>}
      {blocks.length ? <ol className="day-list" aria-label="Today’s blocks">
        {blocks.map((block, index) => <BlockItem key={block.id} block={block} current={block.id === current?.id} clockOffset={today.clockOffset} online={online} canStart={canStart}
          onMove={today.badDay ? undefined : { up: index > 0 ? () => move(block.id, index - 1) : undefined, down: index < blocks.length - 1 ? () => move(block.id, index + 1) : undefined }}
          onDragStart={today.badDay ? undefined : () => setDragged(block.id)}
          onDrop={dragged && dragged !== block.id ? () => { move(dragged, index); setDragged(null); } : undefined} />)}
      </ol> : <EmptyState title={today.dayOff ? "Day off" : "Nothing planned"} description={today.dayOff ? "Nothing to do here." : undefined}
        action={<div className="day-empty-actions"><button className="secondary-button" disabled={!online || act.isPending} onClick={() => act.mutate("load_template")}>{today.dayOff ? "Work today after all" : "Load weekly template"}</button>{!today.dayOff && <button className="text-button" disabled={!online} onClick={() => setDialog("add")}><Plus size={14} />Add a block</button>}</div>} />}
      {Boolean(blocks.length) && !running && !planned.length && <p className="day-done">That’s everything for today.</p>}
    </main>
    {dialog === "add" && <BlockDialog onClose={() => setDialog(null)} />}
    {dialog === "off" && <DaysOffDialog today={today.date} onClose={() => setDialog(null)} />}
  </>;
}
