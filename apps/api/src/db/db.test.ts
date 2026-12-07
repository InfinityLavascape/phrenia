import { eq, sql } from "drizzle-orm";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, schema, type DbHandle } from "./index";

describe("database", () => {
  let h: DbHandle;
  beforeAll(async () => { h = await createDb(); }, 90_000);
  afterAll(async () => { await h.close(); }, 30_000);

  it("creates every table through migrations", async () => {
    const r = await h.db.execute(sql`select table_name from information_schema.tables where table_schema = 'public' order by 1`);
    const names = (r.rows as { table_name: string }[]).map((x) => x.table_name);
    expect(names).toEqual(expect.arrayContaining([
      "user", "session", "account", "verification", "workspaces", "workspace_members", "projects",
      "tasks", "task_plan_versions", "commits", "branches", "integration_connections",
      "integration_oauth_states", "integration_objects", "integration_mappings", "integration_sync_runs",
      "ai_preferences", "ai_suggestions", "ai_daily_usage", "task_execution_events", "sprints", "sprint_tasks",
      "user_stories", "story_tasks",
    ]));
  });
  it("applying migrations a second time changes nothing", async () => {
    const client = new PGlite();
    const db = drizzle(client, { schema });
    const folder = fileURLToPath(new URL("../../drizzle", import.meta.url));
    await migrate(db, { migrationsFolder: folder });
    await expect(migrate(db, { migrationsFolder: folder })).resolves.not.toThrow();
    await client.close();
<<<<<<< Updated upstream
  }, 90_000);
  it("repairs a missing execution-events table before applying later migrations", async () => {
    const folder = await mkdtemp(join(tmpdir(), "phrenia-migration-repair-"));
    const metaFolder = join(folder, "meta");
    const client = new PGlite();
    try {
      await mkdir(metaFolder);
      const baseSql = await readFile(join(fileURLToPath(new URL("../../drizzle", import.meta.url)), "0000_real_doomsday.sql"), "utf8");
      const repairSql = await readFile(join(fileURLToPath(new URL("../../drizzle", import.meta.url)), "0008_premium_rattler.sql"), "utf8");
      await writeFile(join(folder, "0000_real_doomsday.sql"), baseSql);
      const baseEntry = { idx: 0, version: "7", when: 1795829696645, tag: "0000_real_doomsday", breakpoints: true };
      const repairEntry = { idx: 1, version: "7", when: 1796139808949, tag: "0008_premium_rattler", breakpoints: true };
      const writeJournal = (entries: typeof baseEntry[]) =>
        writeFile(join(metaFolder, "_journal.json"), JSON.stringify({ version: "7", dialect: "postgresql", entries }));
      await writeJournal([baseEntry]);
      const db = drizzle(client, { schema });
      await migrate(db, { migrationsFolder: folder });
      await client.exec('DROP TABLE "task_execution_events" CASCADE;');
      await writeFile(join(folder, "0008_premium_rattler.sql"), repairSql);
      await writeJournal([baseEntry, repairEntry]);

      await migrate(db, { migrationsFolder: folder });

      const columns = await db.execute(sql`
        SELECT column_name FROM information_schema.columns
        WHERE table_name = 'task_execution_events'
      `);
      expect(columns.rows.map((row) => (row as { column_name: string }).column_name)).toEqual(expect.arrayContaining([
        "id", "project_id", "task_id", "user_id", "from_status", "to_status", "story_points", "occurred_at",
      ]));
    } finally {
      await client.close();
      await rm(folder, { recursive: true, force: true });
    }
  }, 90_000);
  it("creates the parent folder for a persistent development database", async () => {
    const parent = await mkdtemp(join(tmpdir(), "phrenia-db-parent-"));
    const dir = join(parent, "Phrenia", "dev-db");
    let handle: DbHandle | undefined;
    try {
      handle = await createDb({ devDbDir: dir });
      const result = await handle.db.execute(sql`select 1 as ready`);
      expect(result.rows).toEqual([{ ready: 1 }]);
    } finally {
      await handle?.close();
      await rm(parent, { recursive: true, force: true });
    }
  }, 90_000);
=======
  });
  it("creates missing parent directories for a persistent database", async () => {
    const root = await mkdtemp(join(tmpdir(), "phrenia-db-parent-"));
    let persistent: DbHandle | undefined;
    try {
      const dbDir = join(root, "user-data", "data", "db");
      persistent = await createDb({ devDbDir: dbDir });
      expect((await stat(dirname(dbDir))).isDirectory()).toBe(true);
    } finally {
      await persistent?.close();
      await rm(root, { recursive: true, force: true });
    }
  });
>>>>>>> Stashed changes
  it("enforces foreign keys like real Postgres", async () => {
    await expect(h.db.insert(schema.projects).values({ id: "p", workspaceId: "missing", name: "x", createdBy: "nobody" })).rejects.toThrow();
  });
  it("rejects a duplicate email", async () => {
    await h.db.insert(schema.user).values({ id: "u1", name: "a", email: "dup@example.test" });
    await expect(h.db.insert(schema.user).values({ id: "u2", name: "b", email: "dup@example.test" })).rejects.toThrow();
    expect(await h.db.select().from(schema.user).where(eq(schema.user.id, "u1"))).toHaveLength(1);
  });
});
