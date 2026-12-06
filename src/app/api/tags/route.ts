import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { tags } from "@/db/schema";
import { requireOwner } from "@/lib/auth";
import { tagCreateSchema } from "@/lib/validation";
import { readJsonBody } from "@/lib/http";

export async function GET() {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  try {
    const rows = await db.select().from(tags).where(eq(tags.ownerEmail, owner.email)).orderBy(asc(tags.name));
    return NextResponse.json({ tags: rows });
  } catch {
    return NextResponse.json({ error: "Could not load tags." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  try {
    const body = await readJsonBody(request);
    if (!body.ok) return body.response;
    const parsed = tagCreateSchema.safeParse(body.value);
    if (!parsed.success) return NextResponse.json({ error: "Invalid tag.", details: parsed.error.issues }, { status: 400 });
    const [created] = await db.insert(tags).values({ ...parsed.data, ownerEmail: owner.email }).onConflictDoNothing().returning();
    if (!created) return NextResponse.json({ error: "A tag with this name already exists." }, { status: 409 });
    return NextResponse.json({ tag: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Could not create tag." }, { status: 500 });
  }
}
