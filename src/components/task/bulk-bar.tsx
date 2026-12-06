"use client";

import { Trash2 } from "lucide-react";

export function BulkBar({ count, onDelete, onClear }: { count: number; onDelete: () => void; onClear: () => void }) {
  if (!count) return null;
  return <div className="bulk-bar" role="toolbar" aria-label="Selected task actions"><span>{count} selected</span><button onClick={onDelete}><Trash2 size={14} />Delete</button><button className="text-button" onClick={onClear}>Clear</button></div>;
}
