import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  DIRECT_URL: z.string().min(1),
  AUTH_SECRET: z.string().min(1),
  AUTH_GOOGLE_ID: z.string().min(1),
  AUTH_GOOGLE_SECRET: z.string().min(1),
  ALLOWED_EMAIL: z.string().email(),
  TOKEN_ENCRYPTION_KEY: z.string().min(1),
  AUTH_URL: z.string().url(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const missing = parsed.error.issues.map((issue) => issue.path.join(".")).join(", ");
  throw new Error(`Daymark cannot start. Check required environment variables: ${missing}`);
}

const encryptionKey = Buffer.from(parsed.data.TOKEN_ENCRYPTION_KEY, "base64");
if (encryptionKey.byteLength !== 32) {
  throw new Error("Daymark cannot start. TOKEN_ENCRYPTION_KEY must be a base64 encoded 32-byte key.");
}

export const env = parsed.data;
