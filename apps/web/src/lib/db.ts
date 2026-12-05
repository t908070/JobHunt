import { createDb, type Db } from "@jobhunt/db";

// Connect on first use (not at import), so `next build` works without a database.
// One pool per server process, reused across hot reloads in dev.
const g = globalThis as unknown as { __db?: Db };
export function getDb(): Db {
  return (g.__db ??= createDb());
}
