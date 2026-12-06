import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { env } from "@/lib/env";
import * as schema from "@/db/schema";

// Supabase's transaction pooler (Supavisor) hangs on pipelined queries: under concurrent requests
// connections stall forever and every API call times out. One query in flight per connection avoids it.
export const connection = postgres(env.DATABASE_URL, { prepare: false, max: 5, max_pipeline: 1 });

export const db = drizzle(connection, { schema });
