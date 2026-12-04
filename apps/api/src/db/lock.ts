import { rm } from "node:fs/promises";
import { join } from "node:path";

export interface ClearLockOptions { attempts?: number; delayMs?: number }

/**
 * The development database folder keeps a `postmaster.pid` lock file. When the API is killed instead of shut down
 * (a closed terminal, a `tsx watch` restart, copying the folder while the API runs) the file stays behind, and the
 * database must delete it on the next start. On Windows that deletion fails with "Permission denied" while anything
 * else still has the file open (OneDrive, antivirus, a leftover node.exe), and PGlite only reports
 * "failed to initialize properly". Here we delete it ourselves, retrying briefly, and say what to do if we cannot.
 */
export async function clearStaleLock(dir: string, { attempts = 10, delayMs = 300 }: ClearLockOptions = {}): Promise<void> {
  const file = join(dir, "postmaster.pid");
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      await rm(file, { force: true }); // does nothing when the file is not there
      return;
    } catch (e) {
      last = e;
      if (i < attempts - 1) await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  const code = (last as NodeJS.ErrnoException | undefined)?.code ?? "unknown error";
  throw new Error(
    `Cannot delete the old database lock file ${file} (${code}). Something still has the development database open: ` +
    "another dev server or node.exe that did not close, OneDrive, or antivirus. Close other node processes and try again, " +
    "delete that file by hand, or set DEV_DB_DIR in apps/api/.env to a folder outside OneDrive (for example C:/phrenia-dev-db).",
    { cause: last },
  );
}