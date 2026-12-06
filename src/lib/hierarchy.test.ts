import { describe, expect, it } from "vitest";
import { assertCanSetParent, getTaskDepth, HierarchyError, moveTaskToParent, type TaskNode } from "@/lib/hierarchy";

function chain(length: number): TaskNode[] {
  return Array.from({ length }, (_, index) => ({
    id: `task-${index + 1}`,
    parentId: index ? `task-${index}` : null,
    projectId: "project-a",
  }));
}

describe("task hierarchy", () => {
  it("rejects cycles and self-parenting", () => {
    const tasks = chain(3);
    expect(() => assertCanSetParent("task-1", "task-3", tasks)).toThrow(HierarchyError);
    expect(() => assertCanSetParent("task-2", "task-2", tasks)).toThrow(HierarchyError);
  });

  it("allows depth five and rejects depth six", () => {
    const fourLevels = [...chain(4), { id: "loose", parentId: null, projectId: "project-a" }];
    expect(() => assertCanSetParent("loose", "task-4", fourLevels)).not.toThrow();
    const fiveLevels = [...chain(5), { id: "other", parentId: null, projectId: "project-a" }];
    expect(getTaskDepth("task-5", fiveLevels)).toBe(5);
    expect(() => assertCanSetParent("other", "task-5", fiveLevels)).toThrow(HierarchyError);
  });

  it("inherits the new parent's project when a subtask moves", () => {
    const tasks: TaskNode[] = [
      { id: "parent-a", parentId: null, projectId: "project-a" },
      { id: "parent-b", parentId: null, projectId: "project-b" },
      { id: "child", parentId: "parent-a", projectId: "project-a" },
    ];
    expect(moveTaskToParent(tasks[2], "parent-b", tasks)).toEqual({ ...tasks[2], parentId: "parent-b", projectId: "project-b" });
  });
});
