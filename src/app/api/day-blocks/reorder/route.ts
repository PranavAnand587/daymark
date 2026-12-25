import { NextResponse } from "next/server";
import { reorderBlocks } from "@/db/today";
import { requireOwner } from "@/lib/auth";
import { errorResponse, parseBody } from "@/lib/http";
import { dayBlockReorderSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  try {
    await reorderBlocks(owner.email, (await parseBody(request, dayBlockReorderSchema, "Invalid order.")).ids);
    return NextResponse.json({ saved: true });
  } catch (error) {
    return errorResponse(error, "Could not save the order.");
  }
}
