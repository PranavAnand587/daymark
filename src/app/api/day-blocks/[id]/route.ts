import { NextResponse } from "next/server";
import { ownsTask } from "@/db/ownership";
import { editBlock, removeBlock } from "@/db/today";
import { requireOwner } from "@/lib/auth";
import { AppError, errorResponse, parseBody } from "@/lib/http";
import { dayBlockPatchSchema, uuidSchema } from "@/lib/validation";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid block id." }, { status: 400 });
  try {
    const patch = await parseBody(request, dayBlockPatchSchema, "Invalid block.");
    if (patch.taskId && !await ownsTask(owner.email, patch.taskId)) throw new AppError("Task not found.", 404);
    return NextResponse.json({ block: await editBlock(owner.email, id, patch) });
  } catch (error) {
    return errorResponse(error, "Could not save the block.");
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid block id." }, { status: 400 });
  try {
    await removeBlock(owner.email, id);
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return errorResponse(error, "Could not remove the block.");
  }
}
