import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import type { PgDatabase } from "drizzle-orm/pg-core";
import pg from "pg";
import { clearStaleLock } from "./lock";
import * as schema from "./schema";

export type Db = PgDatabase<any, typeof schema>;
export interface DbHandle { db: Db; close: () => Promise<void> }

const migrationsFolder = fileURLToPath(new URL("../../drizzle", import.meta.url));

/**
 * DATABASE_URL set  -> real Postgres (production, Neon).
 * Otherwise         -> in-process Postgres (PGlite): in memory, or in a folder to keep data between runs.
 * Migrations are applied every start; applying them twice does nothing.
 */
export async function createDb(opts: { databaseUrl?: string; devDbDir?: string } = {}): Promise<DbHandle> {
  if (opts.databaseUrl) {
    const pool = new pg.Pool({ connectionString: opts.databaseUrl });
    const db = drizzlePg(pool, { schema });
    await migratePg(db, { migrationsFolder });
    return { db, close: () => pool.end() };
  }
<<<<<<< Updated upstream
  if (opts.devDbDir) {
    await mkdir(dirname(opts.devDbDir), { recursive: true });
    await clearStaleLock(opts.devDbDir);
  }
=======
  if (opts.devDbDir) await mkdir(dirname(opts.devDbDir), { recursive: true });
>>>>>>> Stashed changes
  const client = new PGlite(opts.devDbDir || undefined);
  const db = drizzlePglite(client, { schema });
  await migratePglite(db, { migrationsFolder });
  return { db, close: () => client.close() };
}
export { schema };