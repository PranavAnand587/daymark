import { NextResponse } from "next/server";
import { ownsTask } from "@/db/ownership";
import { addBlock } from "@/db/today";
import { requireOwner } from "@/lib/auth";
import { AppError, errorResponse, parseBody } from "@/lib/http";
import { dayBlockCreateSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  try {
    const input = await parseBody(request, dayBlockCreateSchema, "Invalid block.");
    if (input.taskId && !await ownsTask(owner.email, input.taskId)) throw new AppError("Task not found.", 404);
    return NextResponse.json({ block: await addBlock(owner.email, input) }, { status: 201 });
  } catch (error) {
    return errorResponse(error, "Could not add the block.");
  }
}
