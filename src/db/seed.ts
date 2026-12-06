import { db, connection } from "@/db";
import { settings } from "@/db/schema";

try {
  await db.insert(settings).values({ id: 1 }).onConflictDoNothing();
} finally {
  await connection.end();
}
