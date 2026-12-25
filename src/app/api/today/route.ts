import { NextResponse } from "next/server";
import { getToday, loadTemplate, startBadDay, undoBadDay } from "@/db/today";
import { requireOwner } from "@/lib/auth";
import { errorResponse, parseBody } from "@/lib/http";
import { todayActionSchema } from "@/lib/validation";

const actions = { load_template: loadTemplate, bad_day: startBadDay, undo_bad_day: undoBadDay };

/** Opening the day creates its blocks from the weekly template, once. */
export async function GET() {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  try {
    return NextResponse.json(await getToday(owner.email));
  } catch (error) {
    return errorResponse(error, "Could not load today.");
  }
}

export async function POST(request: Request) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  try {
    const { action } = await parseBody(request, todayActionSchema, "Unknown action.");
    await actions[action](owner.email);
    return NextResponse.json(await getToday(owner.email));
  } catch (error) {
    return errorResponse(error, "Could not update today.");
  }
}
