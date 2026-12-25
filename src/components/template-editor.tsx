"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { useSettings, useUpdateSettings } from "@/hooks/use-settings";
import { blockTypes, defaultTemplate, MAX_BLOCKS, typeLabels, type BlockType, type TemplateBlock, type WeekTemplate } from "@/lib/blocks";

const weekdays = [["1", "Monday"], ["2", "Tuesday"], ["3", "Wednesday"], ["4", "Thursday"], ["5", "Friday"], ["6", "Saturday"], ["7", "Sunday"]] as const;

export function TemplateEditor() {
  const settings = useSettings();
  const update = useUpdateSettings();
  const [draft, setDraft] = useState<WeekTemplate | null>(null);
  const template = draft ?? settings.data?.settings.weekTemplate ?? defaultTemplate;
  const setDay = (day: keyof WeekTemplate, blocks: TemplateBlock[]) => setDraft({ ...template, [day]: blocks });
  const valid = Object.values(template).flat().every((block) => Number.isInteger(block.minutes) && block.minutes >= 1 && block.minutes <= 720);
  return <form className="template-editor" onSubmit={(event) => { event.preventDefault(); if (draft && valid) update.mutate({ weekTemplate: draft }, { onSuccess: () => setDraft(null) }); }}>
    <p className="muted-copy">Each day starts with these blocks the first time you open it. Days you’ve already opened don’t change.</p>
    {weekdays.map(([day, name]) => <fieldset key={day}><legend>{name}</legend>
      {template[day].map((block, index) => {
        const change = (patch: Partial<TemplateBlock>) => setDay(day, template[day].map((item, position) => position === index ? { ...item, ...patch } : item));
        return <div className="template-row" key={index}>
          <select aria-label={`${name} block ${index + 1} type`} value={block.type} onChange={(event) => change({ type: event.target.value as BlockType })}>{blockTypes.map((type) => <option key={type} value={type}>{typeLabels[type]}</option>)}</select>
          <input aria-label={`${name} block ${index + 1} name`} value={block.label} placeholder="Name (optional)" maxLength={60} onChange={(event) => change({ label: event.target.value })} />
          <input aria-label={`${name} block ${index + 1} minutes`} type="number" inputMode="numeric" min={1} max={720} value={block.minutes || ""} onChange={(event) => change({ minutes: Number(event.target.value) })} />
          <button type="button" className="icon-button" aria-label={`Remove ${name} block ${index + 1}`} onClick={() => setDay(day, template[day].filter((_, position) => position !== index))}><X size={15} /></button>
        </div>;
      })}
      {template[day].length < MAX_BLOCKS && <button type="button" className="text-button" onClick={() => setDay(day, [...template[day], { type: "other", label: "", minutes: 60 }])}><Plus size={14} />Add a block</button>}
    </fieldset>)}
    <div className="dialog-actions template-save"><button className="primary-button" disabled={!draft || !valid || update.isPending}>{update.isPending ? "Saving…" : draft ? "Save template" : "Saved"}</button></div>
  </form>;
}
