"use client";

import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { usePark } from "@/hooks/use-review";
import { useUIStore } from "@/stores/ui-store";

/** Q or + from anywhere: saves one line to the parking lot, then closes. */
export function QuickCapture() {
  const open = useUIStore((state) => state.captureOpen);
  const close = useUIStore((state) => state.closeCapture);
  const park = usePark();
  const [text, setText] = useState("");
  // Same key until the text is saved, so a retry after a lost response can't save it twice.
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!text.trim() || park.isPending) return;
    park.mutate({ text, idempotencyKey }, { onSuccess: () => { setText(""); setIdempotencyKey(crypto.randomUUID()); close(); toast("Parked until Sunday."); } });
  }
  return <Dialog open={open} onOpenChange={(value) => { if (!value) close(); }}>
    <DialogContent className="capture-dialog" aria-describedby="capture-description">
      <DialogTitle className="dialog-title">Park it</DialogTitle>
      <DialogDescription id="capture-description" className="dialog-description">Text or a link. You’ll decide what to do with it on Sunday.</DialogDescription>
      <form className="form-grid" onSubmit={submit}>
        <input className="wide" value={text} onChange={(event) => setText(event.target.value)} aria-label="What to save" autoFocus autoComplete="off" maxLength={500} />
        <div className="dialog-actions wide"><button className="primary-button" disabled={!text.trim() || park.isPending}>{park.isPending ? "Saving…" : "Save"}</button></div>
      </form>
    </DialogContent>
  </Dialog>;
}
