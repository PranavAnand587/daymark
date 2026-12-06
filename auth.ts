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
      if (account && profile?.email === env.ALLOWED_EMAIL && account.refresh_token) {
        await db.insert(googleConnection).values({
          id: 1,
          googleAccountEmail: env.ALLOWED_EMAIL,
          encryptedRefreshToken: encryptToken(account.refresh_token),
          scope: account.scope ?? "",
          status: "connected",
        }).onConflictDoUpdate({
          target: googleConnection.id,
          set: {
            googleAccountEmail: env.ALLOWED_EMAIL,
            encryptedRefreshToken: encryptToken(account.refresh_token),
            scope: account.scope ?? "",
            status: "connected",
            updatedAt: new Date(),
          },
        });
      } else if (account && profile?.email === env.ALLOWED_EMAIL) {
        await db.update(googleConnection).set({ status: "connected", updatedAt: new Date() }).where(eq(googleConnection.id, 1));
      }
      return token;
    },
    session({ session, token }) {
      if (session.user && token.email) session.user.email = token.email;
      return session;
    },
  },
});
