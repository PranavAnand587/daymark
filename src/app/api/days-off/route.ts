import { NextResponse } from "next/server";
import { setDaysOff, upcomingDaysOff } from "@/db/today";
import { requireOwner } from "@/lib/auth";
import { errorResponse, parseBody } from "@/lib/http";
import { daysOffSchema } from "@/lib/validation";

export async function GET() {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  try {
    return NextResponse.json({ ranges: await upcomingDaysOff(owner.email) });
  } catch (error) {
    return errorResponse(error, "Could not load days off.");
  }
}

export async function POST(request: Request) {
  const owner = await requireOwner();
  if (owner.response) return owner.response;
  try {
    const { from, to, off } = await parseBody(request, daysOffSchema, "Invalid dates.");
    await setDaysOff(owner.email, from, to, off);
    return NextResponse.json({ ranges: await upcomingDaysOff(owner.email) });
  } catch (error) {
    return errorResponse(error, "Could not save the days off.");
  }
}
