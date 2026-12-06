"use client";

import { useState } from "react";
import { Check } from "lucide-react";

export function TaskCheckbox({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  // Draw the check only after a click, never for rows that load already done.
  const [clicked, setClicked] = useState(false);
  return <button className="task-checkbox" type="button" role="checkbox" aria-checked={checked} aria-label={label} onClick={(event) => { event.stopPropagation(); setClicked(true); onChange(); }}>
    {checked && <Check size={13} strokeWidth={2.5} className={clicked ? "check-draw" : undefined} />}
  </button>;
}
