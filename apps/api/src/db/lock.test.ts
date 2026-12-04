import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { clearStaleLock } from "./lock";

describe("clearStaleLock", () => {
  let dir: string;
  beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), "phrenia-lock-")); });
  afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

  it("does nothing when there is no lock file", async () => {
    await expect(clearStaleLock(dir)).resolves.toBeUndefined();
  });
  it("deletes a lock file left behind and keeps the data", async () => {
    await writeFile(join(dir, "postmaster.pid"), "-42\n/pglite/data\n");
    await writeFile(join(dir, "PG_VERSION"), "19\n");
    await clearStaleLock(dir);
    expect(await readdir(dir)).toEqual(["PG_VERSION"]);
  });
  it("explains what to do when the lock file cannot be deleted", async () => {
    // A folder named postmaster.pid cannot be deleted like a file, on every operating system.
    await mkdir(join(dir, "postmaster.pid"));
    await writeFile(join(dir, "postmaster.pid", "inside"), "x");
    await expect(clearStaleLock(dir, { attempts: 3, delayMs: 1 })).rejects.toThrow(/DEV_DB_DIR/);
  });
});