import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { env } from "@/lib/env";
import * as schema from "@/db/schema";

export const connection = postgres(env.DATABASE_URL, { prepare: false, max: 5 });

export const db = drizzle(connection, { schema });
