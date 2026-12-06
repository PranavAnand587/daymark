import { NextResponse } from "next/server";
import { auth } from "../../auth";

export async function requireOwner() {
  const session = await auth();
  if (!session?.user?.email || session.user.email !== process.env.ALLOWED_EMAIL) {
    return { session: null, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) } as const;
  }
  return { session, response: null } as const;
}
