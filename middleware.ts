import { NextResponse } from "next/server";
import NextAuth from "next-auth";
import authConfig from "./auth.config";
import { isOwnerEmail } from "./src/lib/owner";

const { auth } = NextAuth(authConfig);

export default auth((request) => {
  // Every page needs the owner's session; anyone else goes to the sign-in screen.
  if (!isOwnerEmail(request.auth?.user?.email)) return NextResponse.redirect(new URL("/login", request.url));
});

export const config = {
  matcher: ["/((?!login|api|manifest.webmanifest|precache-assets.json|sw.js|icons|offline|_next/static|_next/image|favicon.ico).*)"],
};
