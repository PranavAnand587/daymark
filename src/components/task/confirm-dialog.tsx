"use client";

import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel = "Confirm", onConfirm }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: () => void;
}) {
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent aria-describedby="confirm-description">
    <DialogTitle className="dialog-title">{title}</DialogTitle><DialogDescription id="confirm-description" className="dialog-description">{description}</DialogDescription>
    <div className="dialog-actions"><DialogClose asChild><button className="secondary-button">Cancel</button></DialogClose><button className="danger-button" onClick={onConfirm}>{confirmLabel}</button></div>
  </DialogContent></Dialog>;
}
