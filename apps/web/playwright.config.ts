import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const chromePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const useChrome = existsSync(chromePath);
const testDbDir = join(tmpdir(), `phrenia-playwright-${process.pid}`);

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  use: {
    ...(useChrome ? devices["Desktop Chrome"] : devices["Desktop Firefox"]),
    baseURL: "http://localhost:5173",
    trace: "retain-on-failure",
    launchOptions: useChrome ? { executablePath: chromePath } : undefined,
  },
  webServer: [
    {
      command: "corepack pnpm --filter @phrenia/api dev",
      cwd: "../..",
      url: "http://localhost:8787/health",
      env: { DEV_DB_DIR: testDbDir },
      reuseExistingServer: true,
      timeout: 180_000,
    },
    {
      command: "corepack pnpm --filter @phrenia/web dev",
      cwd: "../..",
      url: "http://localhost:5173",
      reuseExistingServer: true,
      timeout: 120_000,
    },
  ],
});
