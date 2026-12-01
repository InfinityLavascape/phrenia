import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret } from "./crypto";

const key = "0123456789abcdef".repeat(4);

describe("integration secret encryption", () => {
  it("round trips with authenticated AES-GCM encryption", () => {
    const encrypted = encryptSecret("token-value", key, "local-v1");
    expect(encrypted).toMatchObject({ keyId: "local-v1" });
    expect(encrypted.ciphertext).not.toContain("token-value");
    expect(decryptSecret(encrypted, key)).toBe("token-value");
  });

  it("rejects malformed keys and ciphertext tampering", () => {
    expect(() => encryptSecret("token", "bad", "v1")).toThrow(/64 hexadecimal/);
    const encrypted = encryptSecret("token-value", key, "local-v1");
    expect(() => decryptSecret({ ...encrypted, ciphertext: "dGFtcGVyZWQ" }, key)).toThrow();
    expect(() => decryptSecret(encrypted, "f".repeat(64))).toThrow();
  });
});
