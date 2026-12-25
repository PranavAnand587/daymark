import { NextResponse } from "next/server";
import { claimAlert, finishBlock, pauseBlock, restoreBlock, skipBlock, startBlock } from "@/db/today";
import { requireOwner } from "@/lib/auth";
import { errorResponse, parseBody } from "@/lib/http";
import { dayBlockActionSchema, uuidSchema } from "@/lib/validation";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid block id." }, { status: 400 });
  try {
    const input = await parseBody(request, dayBlockActionSchema, "Invalid block action.");
    if (input.action === "alert") return NextResponse.json({ claimed: await claimAlert(owner.email, id) });
    const block = input.action === "start" ? await startBlock(owner.email, id)
      : input.action === "pause" ? await pauseBlock(owner.email, id, input.at)
        : input.action === "finish" ? await finishBlock(owner.email, id, input)
          : input.action === "skip" ? await skipBlock(owner.email, id, input.reason)
            : await restoreBlock(owner.email, id);
    return NextResponse.json({ block });
  } catch (error) {
    return errorResponse(error, "Could not update the block.");
  }
}
