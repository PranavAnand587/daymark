import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { tasks } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { getDescendantIds } from "@/lib/hierarchy";
import { uuidSchema } from "@/lib/validation";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid task id." }, { status: 400 });
  const [root] = await db.select({ id: tasks.id }).from(tasks).where(and(eq(tasks.id, id), eq(tasks.ownerEmail, owner.email))).limit(1);
  if (!root) return NextResponse.json({ error: "Task not found." }, { status: 404 });
  const all = await db.select().from(tasks).where(eq(tasks.ownerEmail, owner.email));
  const descendantIds = getDescendantIds(id, all);
  const rows = all.filter((task) => descendantIds.includes(task.id));
  return NextResponse.json({ taskId: id, descendants: rows });
}
