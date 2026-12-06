export const MAX_TASK_DEPTH = 5;

export interface TaskNode {
  id: string;
  parentId: string | null;
  projectId: string | null;
}

export class HierarchyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HierarchyError";
  }
}

export function getTaskDepth(taskId: string, tasks: readonly TaskNode[]): number {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  let current = byId.get(taskId);
  if (!current) throw new HierarchyError("Task was not found.");
  let depth = 1;
  const visited = new Set([taskId]);
  while (current.parentId) {
    if (visited.has(current.parentId)) throw new HierarchyError("Task hierarchy contains a cycle.");
    visited.add(current.parentId);
    current = byId.get(current.parentId);
    if (!current) throw new HierarchyError("Task parent was not found.");
    depth += 1;
  }
  return depth;
}

export function getDescendantIds(taskId: string, tasks: readonly TaskNode[]): string[] {
  const children = new Map<string, string[]>();
  for (const task of tasks) {
    if (!task.parentId) continue;
    const current = children.get(task.parentId) ?? [];
    current.push(task.id);
    children.set(task.parentId, current);
  }
  const descendants: string[] = [];
  const pending = [...(children.get(taskId) ?? [])];
  const visited = new Set([taskId]);
  while (pending.length) {
    const id = pending.pop()!;
    if (visited.has(id)) throw new HierarchyError("Task hierarchy contains a cycle.");
    visited.add(id);
    descendants.push(id);
    pending.push(...(children.get(id) ?? []));
  }
  return descendants;
}

export function getSubtreeHeight(taskId: string, tasks: readonly TaskNode[]): number {
  const descendants = getDescendantIds(taskId, tasks);
  const depths = new Map<string, number>([[taskId, 1]]);
  let max = 1;
  const byId = new Map(tasks.map((task) => [task.id, task]));
  for (const id of descendants) {
    const task = byId.get(id);
    if (!task?.parentId) continue;
    const depth = (depths.get(task.parentId) ?? 0) + 1;
    depths.set(id, depth);
    max = Math.max(max, depth);
  }
  return max;
}

export function assertCanSetParent(taskId: string, parentId: string | null, tasks: readonly TaskNode[]): void {
  const task = tasks.find((item) => item.id === taskId);
  if (!task) throw new HierarchyError("Task was not found.");
  if (!parentId) return;
  if (parentId === taskId) throw new HierarchyError("A task cannot be its own parent.");
  const parent = tasks.find((item) => item.id === parentId);
  if (!parent) throw new HierarchyError("Parent task was not found.");
  if (getDescendantIds(taskId, tasks).includes(parentId)) throw new HierarchyError("A task cannot be moved under its descendant.");

  const parentDepth = getTaskDepth(parentId, tasks);
  const subtreeHeight = getSubtreeHeight(taskId, tasks);
  const movedHeight = subtreeHeight + parentDepth;
  if (movedHeight > MAX_TASK_DEPTH) throw new HierarchyError(`Tasks can be nested up to ${MAX_TASK_DEPTH} levels.`);
}

export function moveTaskToParent<T extends TaskNode>(task: T, parentId: string | null, tasks: readonly TaskNode[]): T {
  assertCanSetParent(task.id, parentId, tasks);
  if (!parentId) return { ...task, parentId };
  const parent = tasks.find((item) => item.id === parentId)!;
  return { ...task, parentId, projectId: parent.projectId };
}
