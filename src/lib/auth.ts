import { NextResponse } from "next/server";
import { auth } from "../../auth";

/** The signed-in user. `email` (lowercased) is the owner key for every row they can see. */
export async function requireOwner() {
  const session = await auth();
  const email = session?.user?.email?.trim().toLowerCase();
  if (!session || !email) {
    return { email: null, session: null, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) } as const;
  }
  return { email, session, response: null } as const;
}
