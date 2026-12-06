import NextAuth from "next-auth";
import { eq } from "drizzle-orm";
import authConfig from "./auth.config";
import { db } from "@/db";
import { googleConnection } from "@/db/schema";
import { encryptToken } from "@/lib/crypto";
import { env } from "@/lib/env";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  secret: env.AUTH_SECRET,
  callbacks: {
    signIn: authConfig.callbacks.signIn,
    async jwt({ token, account, profile }) {
      // On sign-in, save this user's Google refresh token so their own calendar can be read later.
      const email = profile?.email?.trim().toLowerCase();
      if (account && email && account.refresh_token) {
        const values = { googleAccountEmail: email, encryptedRefreshToken: encryptToken(account.refresh_token), scope: account.scope ?? "", status: "connected" as const };
        await db.insert(googleConnection).values({ ownerEmail: email, ...values })
          .onConflictDoUpdate({ target: googleConnection.ownerEmail, set: { ...values, updatedAt: new Date() } });
      } else if (account && email) {
        await db.update(googleConnection).set({ status: "connected", updatedAt: new Date() }).where(eq(googleConnection.ownerEmail, email));
      }
      return token;
    },
    session({ session, token }) {
      if (session.user && token.email) session.user.email = token.email;
      return session;
    },
  },
});
