"use client";

import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";

const EMPTY = "__any"; // Radix Select reserves "" for "no value"

/** A chip that opens a small menu: "Label  Value ⌄". Tinted when it differs from its default. */
export function FilterChip({ label, value, onChange, options, defaultValue = "" }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: [value: string, text: string][];
  defaultValue?: string;
}) {
  return <Select.Root value={value || EMPTY} onValueChange={(next) => onChange(next === EMPTY ? "" : next)}>
    <Select.Trigger className={`filter-chip${value !== defaultValue ? " is-active" : ""}`}>
      <span className="filter-chip-label">{label}</span>
      <span className="filter-chip-value"><Select.Value /></span>
      <Select.Icon asChild><ChevronDown size={13} /></Select.Icon>
    </Select.Trigger>
    <Select.Portal>
      <Select.Content className="select-menu" position="popper" side="bottom" align="start" sideOffset={6}>
        <Select.Viewport>
          {options.map(([optionValue, text]) => <Select.Item key={optionValue || EMPTY} value={optionValue || EMPTY} className="select-item">
            <Select.ItemText>{text}</Select.ItemText>
            <Select.ItemIndicator className="select-check"><Check size={13} /></Select.ItemIndicator>
          </Select.Item>)}
        </Select.Viewport>
      </Select.Content>
    </Select.Portal>
  </Select.Root>;
}

export const priorityOptions: [string, string][] = [["", "Any"], ["urgent", "Urgent"], ["high", "High"], ["medium", "Medium"], ["low", "Low"], ["none", "None"]];
export const statusOptions: [string, string][] = [["", "Open"], ["inbox", "Inbox"], ["next", "Next"], ["in_progress", "In progress"], ["waiting", "Waiting"], ["done", "Done"], ["cancelled", "Cancelled"]];
