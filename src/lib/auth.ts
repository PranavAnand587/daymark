import { NextResponse } from "next/server";
import { auth } from "../../auth";
import { isOwnerEmail } from "@/lib/owner";

export async function requireOwner() {
  const session = await auth();
  const email = session?.user?.email?.trim().toLowerCase();
  // Sessions from anyone but the owner (e.g. issued while sign-up was open) are refused too.
  if (!session || !email || !isOwnerEmail(email)) return { email: null, session: null, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) } as const;
  return { email, session, response: null } as const;
}
