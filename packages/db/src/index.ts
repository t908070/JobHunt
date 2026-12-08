import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export * from "./schema";
export { schema };

export function createDb(url = process.env.DATABASE_URL) {
  if (!url) throw new Error("DATABASE_URL is not set");
  const { hostname, port } = new URL(url);
  const local = hostname === "localhost" || hostname === "127.0.0.1";
  const client = postgres(url, {
    max: 10,
    // Hosted databases (Supabase) take SSL; the local one doesn't.
    ssl: local ? false : "require",
    // Supabase's transaction pooler (port 6543), used from serverless functions,
    // doesn't support prepared statements.
    prepare: port !== "6543",
  });
  return drizzle(client, { schema, casing: "snake_case" });
}

export type Db = ReturnType<typeof createDb>;

// Apps import query helpers from here, so the whole repo shares one drizzle-orm instance.
export { and, desc, eq, inArray, isNull, or, sql } from "drizzle-orm";
