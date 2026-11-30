import { createHash } from "node:crypto";

/** JSON with sorted keys, so equal data always gives the same text and the same hash. */
export function canonicalJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).sort().filter((k) => o[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`).join(",")}}`;
  }
  return JSON.stringify(v) ?? "null";
}

export const hashFields = (fields: Record<string, unknown>): string => createHash("sha256").update(canonicalJson(fields)).digest("hex");
