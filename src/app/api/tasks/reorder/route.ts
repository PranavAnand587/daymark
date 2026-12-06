import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { tasks } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { assertCanSetParent, HierarchyError } from "@/lib/hierarchy";
import { readJsonBody } from "@/lib/http";
import { taskReorderSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  try {
    const body = await readJsonBody(request);
    if (!body.ok) return body.response;
    const parsed = taskReorderSchema.safeParse(body.value);
    if (!parsed.success) return NextResponse.json({ error: "Invalid task order.", details: parsed.error.issues }, { status: 400 });
    const all = await db.select({ id: tasks.id, parentId: tasks.parentId, projectId: tasks.projectId }).from(tasks).where(eq(tasks.ownerEmail, owner.email));
    const ownIds = new Set(all.map((task) => task.id));
    if (parsed.data.items.some((item) => !ownIds.has(item.id))) return NextResponse.json({ error: "Task not found." }, { status: 404 });
    await db.transaction(async (tx) => {
      for (const item of parsed.data.items) {
        const changes: { sortOrder: number; updatedAt: Date; parentId?: string | null; projectId?: string | null } = {
          sortOrder: item.sortOrder,
          updatedAt: new Date(),
        };
        if (Object.hasOwn(item, "parentId")) {
          assertCanSetParent(item.id, item.parentId ?? null, all);
          changes.parentId = item.parentId ?? null;
          if (item.parentId) changes.projectId = all.find((task) => task.id === item.parentId)?.projectId ?? null;
        }
        await tx.update(tasks).set(changes).where(and(eq(tasks.id, item.id), eq(tasks.ownerEmail, owner.email)));
      }
    });
    return NextResponse.json({ reordered: parsed.data.items.length });
  } catch (error) {
    if (error instanceof HierarchyError) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ error: "Could not reorder tasks." }, { status: 500 });
  }
}
