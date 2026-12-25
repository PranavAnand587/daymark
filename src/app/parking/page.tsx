"use client";

import { toast } from "sonner";
import { EmptyState } from "@/components/task/empty-state";
import { ErrorState } from "@/components/task/error-state";
import { Skeleton } from "@/components/task/skeleton";
import { Proof } from "@/components/today/block-item";
import { useParking, usePark, useReviewParked } from "@/hooks/use-review";

export default function ParkingPage() {
  const query = useParking();
  const review = useReviewParked();
  const park = usePark();
  const decide = (item: { id: string; text: string }, action: "delete" | "keep" | "task") => review.mutate({ id: item.id, action }, { onSuccess: () => {
    if (action === "task") toast("Now a task, in your Inbox.");
    if (action === "delete") toast("Deleted.", { action: { label: "Undo", onClick: () => park.mutate({ text: item.text, idempotencyKey: crypto.randomUUID() }) } });
  } });
  return <>
    <header className="page-header"><h1 className="page-title">Parking lot</h1></header>
    <main className="page-content day-page">
      {query.isError ? <ErrorState message={query.error.message} onRetry={() => void query.refetch()} /> : !query.data ? <Skeleton rows={3} />
        : !query.data.open ? <EmptyState title={`${query.data.count} saved`} description="The list opens on Sunday." />
          : query.data.items.length ? <ul className="plain-list parking-list">{query.data.items.map((item) => <li key={item.id}><Proof text={item.text} />
            <span className="parking-actions">
              <button className="text-button" disabled={review.isPending} onClick={() => decide(item, "delete")}>Delete</button>
              <button className="text-button" disabled={review.isPending} onClick={() => decide(item, "keep")}>Keep</button>
              <button className="secondary-button" disabled={review.isPending} onClick={() => decide(item, "task")}>Make a task</button>
            </span></li>)}</ul>
            : <EmptyState title="All sorted." description={query.data.count ? `${query.data.count} kept for next Sunday.` : "Nothing is parked."} />}
    </main>
  </>;
}
