const DAY = 86_400_000;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export const isDateOnly = (s: string): boolean => DATE_ONLY.test(s);

/** Start instant in ms (UTC). A date-only value starts at 00:00 of that day. NaN if unreadable. */
export const startOf = (s: string): number => Date.parse(isDateOnly(s) ? `${s}T00:00:00Z` : s);

/** End bound in ms (exclusive). A date-only value covers the whole day, so it ends at the next midnight. */
export const endOf = (s: string): number => (isDateOnly(s) ? Date.parse(`${s}T00:00:00Z`) + DAY : Date.parse(s));

export interface Range { start: number; end: number }

export function toRange(start: unknown, end: unknown): Range | null {
  if (typeof start !== "string" || typeof end !== "string") return null;
  const s = startOf(start), e = endOf(end);
  return Number.isFinite(s) && Number.isFinite(e) && e > s ? { start: s, end: e } : null;
}

export const overlaps = (a: Range, b: Range): boolean => a.start < b.end && b.start < a.end;
