"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ExternalLink, Plus, Trash2 } from "lucide-react";
import { ApplicationForm } from "@/components/application-form";
import { ConfirmDialog } from "@/components/task/confirm-dialog";
import { EmptyState } from "@/components/task/empty-state";
import { ErrorState } from "@/components/task/error-state";
import { Skeleton } from "@/components/task/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useApplications, useDeleteApplication, type Application } from "@/hooks/use-review";
import { applicationStatuses, applicationStatusLabels, formatDay } from "@/lib/blocks";

function JobsScreen() {
  const query = useApplications();
  const remove = useDeleteApplication();
  const router = useRouter();
  // The week view links straight to one application.
  const editing = useSearchParams().get("edit");
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<Application | null>(null);
  const applications = query.data?.applications ?? [];
  const selected = applications.find((item) => item.id === editing);
  const close = () => { setAdding(false); if (editing) router.replace("/jobs", { scroll: false }); };

  return <>
    <header className="page-header"><h1 className="page-title">Job applications</h1><button className="secondary-button" onClick={() => setAdding(true)}><Plus size={15} />Add</button></header>
    <main className="page-content day-page">
      {query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : !query.data ? <Skeleton rows={5} />
        : !applications.length ? <EmptyState title="No applications yet." description="Finishing a jobs block offers to add one." />
          : applicationStatuses.map((status) => [status, applications.filter((item) => item.status === status)] as const).filter(([, items]) => items.length).map(([status, items]) => <section key={status}>
            <h2>{applicationStatusLabels[status]} <small>{items.length}</small></h2>
            <ul className="plain-list">{items.map((item) => <li key={item.id}>
              <button className="row-main" onClick={() => router.replace(`/jobs?edit=${item.id}`, { scroll: false })}><strong>{item.company}</strong>{item.role && ` ${item.role}`}
                <small>{[item.appliedDate && `applied ${formatDay(item.appliedDate, "d LLL")}`, item.nextAction && `next: ${item.nextAction}${item.nextActionDate ? ` (${formatDay(item.nextActionDate, "d LLL")})` : ""}`].filter(Boolean).join(" · ")}</small></button>
              {item.link && <a className="icon-button" href={item.link} target="_blank" rel="noreferrer" aria-label={`Open ${item.company} posting`}><ExternalLink size={15} /></a>}
              <button className="icon-button danger-icon-button" aria-label={`Delete ${item.company}`} onClick={() => setDeleting(item)}><Trash2 size={15} /></button>
            </li>)}</ul>
          </section>)}
    </main>
    {(adding || selected) && <Dialog open onOpenChange={(open) => { if (!open) close(); }}><DialogContent aria-describedby="application-description">
      <DialogTitle className="dialog-title">{selected ? selected.company : "Add an application"}</DialogTitle>
      <DialogDescription id="application-description" className="dialog-description">Only the company is needed.</DialogDescription>
      <ApplicationForm key={selected?.id ?? "new"} initial={selected} onDone={close} />
    </DialogContent></Dialog>}
    <ConfirmDialog open={Boolean(deleting)} onOpenChange={(open) => { if (!open) setDeleting(null); }} title={`Delete ${deleting?.company ?? ""}?`} description="This removes the application and its notes. This can’t be undone." confirmLabel={remove.isPending ? "Deleting…" : "Delete"} onConfirm={() => deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })} />
  </>;
}

export default function JobsPage() {
  return <Suspense fallback={<main className="page-content"><Skeleton /></main>}><JobsScreen /></Suspense>;
}
