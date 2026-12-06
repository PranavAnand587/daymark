export interface ProjectTaskState {
  status: "inbox" | "next" | "in_progress" | "waiting" | "done" | "cancelled";
}

export function calculateProjectProgress(tasks: readonly ProjectTaskState[]) {
  const counted = tasks.filter((task) => task.status !== "cancelled");
  const done = counted.filter((task) => task.status === "done").length;
  const total = counted.length;
  return { done, total, open: total - done, percent: total === 0 ? 0 : Math.round((done / total) * 100) };
}
