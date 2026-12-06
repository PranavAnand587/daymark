import { Flag } from "lucide-react";
import type { Task } from "@/hooks/use-tasks";

const labels: Record<Task["priority"], string> = { urgent: "Urgent", high: "High", medium: "Medium", low: "Low", none: "No priority" };
const classes: Record<Task["priority"], string> = { urgent: "priority-urgent", high: "priority-high", medium: "priority-medium", low: "priority-low", none: "priority-none" };

export function PriorityIcon({ priority }: { priority: Task["priority"] }) {
  if (priority === "none") return null;
  return <span className={`priority-icon ${classes[priority]}`} role="img" aria-label={`${labels[priority]} priority`} title={`${labels[priority]} priority`}><Flag size={14} fill={priority === "urgent" ? "currentColor" : "none"} /></span>;
}
