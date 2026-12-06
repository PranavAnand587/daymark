import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { projectReorderSchema } from "@/lib/validation";
import { readJsonBody } from "@/lib/http";

export async function POST(request: Request) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = projectReorderSchema.safeParse(body.value);
  if (!parsed.success) return NextResponse.json({ error: "Invalid project order.", details: parsed.error.issues }, { status: 400 });
  try {
    await db.transaction(async (tx) => {
      for (const item of parsed.data.items) await tx.update(projects).set({ sortOrder: item.sortOrder, updatedAt: new Date() }).where(eq(projects.id, item.id));
    });
    return NextResponse.json({ reordered: parsed.data.items.length });
  } catch {
    return NextResponse.json({ error: "Could not reorder projects." }, { status: 500 });
  }
}
