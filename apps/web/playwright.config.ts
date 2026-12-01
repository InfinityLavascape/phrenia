import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";

const chromePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const useChrome = existsSync(chromePath);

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
      command: "pnpm --filter @phrenia/api dev",
      cwd: "../..",
      url: "http://localhost:8787/health",
      reuseExistingServer: true,
      timeout: 120_000,
    },
    {
      command: "pnpm --filter @phrenia/web dev",
      cwd: "../..",
      url: "http://localhost:5173",
      reuseExistingServer: true,
      timeout: 120_000,
    },
  ],
});
