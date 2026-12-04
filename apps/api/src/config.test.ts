import { describe, expect, it } from "vitest";
import { join } from "node:path";
import { loadConfig } from "./config";

describe("integration configuration", () => {
  it("uses a persistent local-data folder for development PGlite by default", () => {
    const config = loadConfig({ LOCALAPPDATA: "C:\\Users\\tester\\AppData\\Local" });
    expect(config.devDbDir).toBe(join("C:\\Users\\tester\\AppData\\Local", "Phrenia", "dev-db"));
  });

  it("allows an explicit development database folder", () => {
    expect(loadConfig({ DEV_DB_DIR: "C:\\phrenia-dev-db" }).devDbDir).toBe("C:\\phrenia-dev-db");
  });

  it("loads the current encryption key and retained rotation keys", () => {
    const config = loadConfig({
      INTEGRATION_ENCRYPTION_KEY_ID: "current",
      INTEGRATION_ENCRYPTION_KEY: "a".repeat(64),
      INTEGRATION_ENCRYPTION_KEYRING: JSON.stringify({ previous: "b".repeat(64) }),
    });
    expect(config.integrationEncryptionKeyRing).toEqual({
      current: "a".repeat(64),
      previous: "b".repeat(64),
    });
  });

  it("rejects malformed encryption key configuration", () => {
    expect(() => loadConfig({ INTEGRATION_ENCRYPTION_KEYRING: "[]" })).toThrow(/JSON object/);
    expect(() => loadConfig({ INTEGRATION_ENCRYPTION_KEY: "short" })).toThrow(/64 hexadecimal/);
  });
});
