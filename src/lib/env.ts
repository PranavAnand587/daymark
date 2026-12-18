import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  DIRECT_URL: z.string().min(1),
  AUTH_SECRET: z.string().min(1),
  AUTH_GOOGLE_ID: z.string().min(1),
  AUTH_GOOGLE_SECRET: z.string().min(1),
  TOKEN_ENCRYPTION_KEY: z.string().min(1),
  OWNER_EMAIL: z.string().email("must be the Google email that owns this Daymark"),
  // Optional on Vercel: Auth.js uses the request host, and the site URL falls back to the production domain.
  AUTH_URL: z.string().url("must be a full URL like https://example.com").optional(),
  VERCEL_PROJECT_PRODUCTION_URL: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const problems = parsed.error.issues.map((issue) => `${issue.path.join(".")} (${issue.message})`).join(", ");
  throw new Error(`Daymark cannot start. Check environment variables: ${problems}`);
}

const encryptionKey = Buffer.from(parsed.data.TOKEN_ENCRYPTION_KEY, "base64");
if (encryptionKey.byteLength !== 32) {
  throw new Error("Daymark cannot start. TOKEN_ENCRYPTION_KEY must be a base64 encoded 32-byte key.");
}

export const env = parsed.data;

/** The public origin, for absolute URLs in metadata. */
export const siteUrl = env.AUTH_URL ?? (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");
