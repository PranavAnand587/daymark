"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { blockTitle } from "@/components/today/block-item";
import { useToday } from "@/hooks/use-today";
import { apiRequest } from "@/lib/api-client";
import { elapsedSeconds } from "@/lib/blocks";
import { notify } from "@/lib/notify";

/** Rings once when the running block reaches its planned time, on whichever page is open. The timer keeps counting. */
export function TimerAlert() {
  const { data } = useToday();
  const running = data?.leftover ?? data?.blocks.find((block) => block.status === "running");
  const offset = data?.clockOffset ?? 0;
  useEffect(() => {
    if (!running || running.notifiedAt) return;
    const left = running.plannedMinutes * 60 - elapsedSeconds(running, Date.now() + offset);
    const timer = setTimeout(() => {
      const ring = () => {
        const message = `${running.plannedMinutes} minutes are up. The timer is still counting.`;
        toast(blockTitle(running), { description: message, duration: 15_000 });
        void notify(blockTitle(running), message).catch(() => undefined);
      };
      // The server lets one device ring. If it can't be reached, ringing here beats silence.
      apiRequest<{ claimed: boolean }>(`/api/day-blocks/${running.id}/action`, { method: "POST", body: JSON.stringify({ action: "alert" }) }).then(({ claimed }) => { if (claimed) ring(); }, ring);
    }, Math.max(0, left) * 1000);
    return () => clearTimeout(timer);
  }, [offset, running]);
  return null;
}
