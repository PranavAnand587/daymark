"use client";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { CaptureInput } from "@/components/task/capture-input";
import { useUIStore } from "@/stores/ui-store";

/** Q from anywhere. Stays open for the next line; Esc closes. */
export function QuickCapture() {
  const open = useUIStore((state) => state.captureOpen);
  const close = useUIStore((state) => state.closeCapture);
  return <Dialog open={open} onOpenChange={(value) => value ? useUIStore.getState().openCapture() : close()}>
    <DialogContent className="capture-dialog" aria-describedby="capture-description">
      <DialogTitle className="dialog-title">Quick capture</DialogTitle>
      <DialogDescription id="capture-description" className="dialog-description">Type naturally: <code>fri 3pm</code> puts it on your calendar, <code>by fri</code> sets a deadline, <code>#project</code>, <code>!high</code>, <code>~30m</code>, <code>every mon</code>.</DialogDescription>
      <CaptureInput autoFocus className="capture-dialog-input" />
      <div className="dialog-actions"><button className="secondary-button" type="button" onClick={close}>Done</button></div>
    </DialogContent>
  </Dialog>;
}
