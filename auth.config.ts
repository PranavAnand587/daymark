import type { NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";
import { isOwnerEmail } from "./src/lib/owner";

const authConfig = {
  secret: process.env.AUTH_SECRET,
  trustHost: true,
  session: { strategy: "jwt" },
  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID ?? "",
      clientSecret: process.env.AUTH_GOOGLE_SECRET ?? "",
      authorization: {
        params: {
          scope: "openid email profile https://www.googleapis.com/auth/calendar.readonly",
          access_type: "offline",
          prompt: "consent",
        },
      },
    }),
  ],
  pages: { signIn: "/login", error: "/login" },
  callbacks: {
    async signIn({ profile }) {
      // Single-user app: only the owner's verified Google account gets in.
      return isOwnerEmail(profile?.email) && profile?.email_verified === true;
    },
  },
} satisfies NextAuthConfig;

export default authConfig;
