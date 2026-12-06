import type { Task } from "@/hooks/use-tasks";

const labels: Record<Task["priority"], string> = { urgent: "Urgent", high: "High", medium: "Medium", low: "Low", none: "No priority" };
const levels: Record<Task["priority"], number> = { none: 0, low: 1, medium: 2, high: 3, urgent: 4 };

// Signal bars, so priority never reads as a deadline flag.
export function PriorityIcon({ priority }: { priority: Task["priority"] }) {
  if (priority === "none") return null;
  const level = levels[priority];
  return <span className={`priority-icon priority-${priority}`} role="img" aria-label={`${labels[priority]} priority`} title={`${labels[priority]} priority`}>
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      {priority === "urgent"
        ? <><rect x="1" y="1" width="12" height="12" rx="3" fill="currentColor" /><path d="M7 3.8v3.9" stroke="var(--surface)" strokeWidth="1.8" strokeLinecap="round" /><circle cx="7" cy="10.1" r="1" fill="var(--surface)" /></>
        : [0, 1, 2].map((bar) => <rect key={bar} x={1.5 + bar * 4.25} y={10 - bar * 3.5} width="2.75" height={2.5 + bar * 3.5} rx="0.9" fill="currentColor" opacity={bar < level ? 1 : 0.25} />)}
    </svg>
  </span>;
}
