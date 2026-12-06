import { NextResponse } from "next/server";
import NextAuth from "next-auth";
import authConfig from "./auth.config";

const { auth } = NextAuth(authConfig);

export default auth((request) => {
  if (!request.auth) return NextResponse.redirect(new URL("/login", request.url));
});

export const config = {
  matcher: ["/((?!login|api|manifest.webmanifest|precache-assets.json|sw.js|icons|offline|_next/static|_next/image|favicon.ico).*)"],
};
