"use client";

import { DateTime } from "luxon";
import { Flag } from "lucide-react";
import { useSettings } from "@/hooks/use-settings";

export function DeadlineLabel({ date, kind, completed = false, timezone: zone }: { date: string | null; kind: "hard" | "soft"; completed?: boolean; timezone?: string }) {
  const settings = useSettings();
  const timezone = zone ?? settings.data?.settings.timezone ?? "Asia/Kolkata";
  if (!date) return null;
  const target = DateTime.fromISO(date, { zone: timezone }).startOf("day");
  const today = DateTime.now().setZone(timezone).startOf("day");
  const overdue = !completed && kind === "hard" && target < today;
  const label = target.hasSame(today, "day") ? "Today" : target.toFormat("LLL d");
  return <span className={`deadline-label deadline-${kind}${overdue ? " deadline-overdue" : ""}`} title={`${kind === "hard" ? "Hard" : "Soft"} deadline ${target.toFormat("cccc, LLLL d")}`}>
    <Flag size={12} fill={kind === "hard" ? "currentColor" : "none"} aria-hidden="true" />
    <span>{overdue ? "Overdue" : label}</span>
  </span>;
}
