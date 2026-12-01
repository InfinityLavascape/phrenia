import { eq, sql } from "drizzle-orm";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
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
    ]));
  });
  it("applying migrations a second time changes nothing", async () => {
    const client = new PGlite();
    const db = drizzle(client, { schema });
    const folder = fileURLToPath(new URL("../../drizzle", import.meta.url));
    await migrate(db, { migrationsFolder: folder });
    await expect(migrate(db, { migrationsFolder: folder })).resolves.not.toThrow();
    await client.close();
  }, 90_000);
  it("enforces foreign keys like real Postgres", async () => {
    await expect(h.db.insert(schema.projects).values({ id: "p", workspaceId: "missing", name: "x", createdBy: "nobody" })).rejects.toThrow();
  });
  it("rejects a duplicate email", async () => {
    await h.db.insert(schema.user).values({ id: "u1", name: "a", email: "dup@example.test" });
    await expect(h.db.insert(schema.user).values({ id: "u2", name: "b", email: "dup@example.test" })).rejects.toThrow();
    expect(await h.db.select().from(schema.user).where(eq(schema.user.id, "u1"))).toHaveLength(1);
  });
});
