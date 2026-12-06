"use client";

import { FormEvent, useRef, useState } from "react";
import { TaskRow } from "@/components/task/task-row";
import { EmptyState } from "@/components/task/empty-state";
import { ErrorState } from "@/components/task/error-state";
import { Skeleton } from "@/components/task/skeleton";
import { useCreateTask, useTasks } from "@/hooks/use-tasks";
import { useUIStore } from "@/stores/ui-store";
import { InboxTaskActions } from "@/components/task/inbox-task-actions";

export default function InboxPage() {
  const [title, setTitle] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const query = useTasks({ view: "inbox", limit: "100" });
  const create = useCreateTask();
  const openTask = useUIStore((state) => state.openTask);

  function submit(event: FormEvent) {
    event.preventDefault();
    const value = title.trim();
    if (!value || create.isPending) return;
    create.mutate({ title: value }, { onSuccess: () => { setTitle(""); input.current?.focus(); } });
  }

  return <>
    <header className="page-header"><h1 className="page-title">Inbox</h1></header>
    <main className="page-content">
      <form className="quick-add" onSubmit={submit}><input ref={input} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Add to inbox" aria-label="Add task to inbox" autoComplete="off" /><button type="submit" disabled={!title.trim() || create.isPending}>Add</button></form>
      {query.isPending ? <Skeleton /> : query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} />
        : query.data.items.length ? <div className="task-list">{query.data.items.map((task) => <div className="inbox-row" key={task.id}><TaskRow task={task} onOpen={() => openTask(task.id)} /><InboxTaskActions task={task} /></div>)}</div>
          : <EmptyState title="Nothing waiting in your inbox." description="Capture a task here, then decide when it belongs on your schedule." />}
    </main>
  </>;
}
