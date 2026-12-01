import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export interface EncryptedSecret {
  keyId: string;
  iv: string;
  ciphertext: string;
  authTag: string;
}

function decodeKey(keyHex: string): Buffer {
  if (!/^[\da-f]{64}$/i.test(keyHex)) {
    throw new Error("INTEGRATION_ENCRYPTION_KEY must be 64 hexadecimal characters");
  }
  return Buffer.from(keyHex, "hex");
}

export function encryptSecret(value: string, keyHex: string, keyId: string): EncryptedSecret {
  if (!keyId.trim()) throw new Error("Encryption key id is required");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", decodeKey(keyHex), iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return {
    keyId,
    iv: iv.toString("base64url"),
    ciphertext: ciphertext.toString("base64url"),
    authTag: cipher.getAuthTag().toString("base64url"),
  };
}

export function decryptSecret(secret: EncryptedSecret, keyHex: string): string {
  const decipher = createDecipheriv("aes-256-gcm", decodeKey(keyHex), Buffer.from(secret.iv, "base64url"));
  decipher.setAuthTag(Buffer.from(secret.authTag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(secret.ciphertext, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}
