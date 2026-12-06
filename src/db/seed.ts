import { db, connection } from "@/db";
import { settings } from "@/db/schema";

// Dev-only: pre-create the settings row for one user. Usage: npm run db:seed -- you@example.com
// (Not required: settings are created automatically on a user's first visit.)
const email = process.argv[2]?.trim().toLowerCase();
try {
  if (!email) console.log("Usage: npm run db:seed -- you@example.com");
  else await db.insert(settings).values({ ownerEmail: email }).onConflictDoNothing();
} finally {
  await connection.end();
}
