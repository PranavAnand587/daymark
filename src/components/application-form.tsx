"use client";

import { type FormEvent, useState } from "react";
import { useSaveApplication, type Application } from "@/hooks/use-review";
import { applicationStatuses, applicationStatusLabels, type ApplicationStatus } from "@/lib/blocks";

const blank: Omit<Application, "id"> = { company: "", role: "", link: null, status: "to_apply", appliedDate: null, nextAction: "", nextActionDate: null, contact: "", notes: "" };

export function ApplicationForm({ initial, onDone, cancelLabel = "Cancel" }: { initial?: Partial<Application>; onDone: () => void; cancelLabel?: string }) {
  const [fields, setFields] = useState({ ...blank, ...initial });
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const save = useSaveApplication();
  const set = <K extends keyof typeof fields>(name: K, value: (typeof fields)[K]) => setFields((current) => ({ ...current, [name]: value }));

  function submit(event: FormEvent) {
    event.preventDefault();
    const { company, role, link, status, appliedDate, nextAction, nextActionDate, contact, notes } = fields;
    save.mutate({ id: initial?.id, idempotencyKey, company, role, link: link ?? "", status, appliedDate, nextAction, nextActionDate, contact, notes }, { onSuccess: onDone });
  }

  return <form className="form-grid" onSubmit={submit}>
    <label>Company<input value={fields.company} onChange={(event) => set("company", event.target.value)} required maxLength={120} autoFocus={!initial?.company} /></label>
    <label>Role<input value={fields.role} onChange={(event) => set("role", event.target.value)} maxLength={120} autoFocus={Boolean(initial?.company) && !initial?.id} /></label>
    <label className="wide">Link<input inputMode="url" value={fields.link ?? ""} onChange={(event) => set("link", event.target.value)} maxLength={2000} /></label>
    <label>Status<select value={fields.status} onChange={(event) => set("status", event.target.value as ApplicationStatus)}>{applicationStatuses.map((status) => <option key={status} value={status}>{applicationStatusLabels[status]}</option>)}</select></label>
    <label>Applied on<input type="date" value={fields.appliedDate ?? ""} onChange={(event) => set("appliedDate", event.target.value || null)} /></label>
    <label>Next action<input value={fields.nextAction} onChange={(event) => set("nextAction", event.target.value)} maxLength={300} /></label>
    <label>Next action date<input type="date" value={fields.nextActionDate ?? ""} onChange={(event) => set("nextActionDate", event.target.value || null)} /></label>
    <label className="wide">Contact<input value={fields.contact} onChange={(event) => set("contact", event.target.value)} maxLength={200} /></label>
    <label className="wide">Notes<textarea value={fields.notes} onChange={(event) => set("notes", event.target.value)} maxLength={5000} rows={3} /></label>
    <div className="dialog-actions wide"><button type="button" className="secondary-button" onClick={onDone}>{cancelLabel}</button><button className="primary-button" disabled={save.isPending || !fields.company.trim()}>{save.isPending ? "Saving…" : initial?.id ? "Save" : "Add application"}</button></div>
  </form>;
}
