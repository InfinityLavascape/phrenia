import type { StoredFields } from "@phrenia/shared";

export interface Axis { start: Date; days: number; todayIndex: number }
export function makeAxis(today: Date, weeks: 2 | 4 | 8 = 4): Axis {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 3, 12);
  return { start, days: weeks * 7, todayIndex: 3 };
}
export function dayIndex(date: Date, axis: Axis) {
  return Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(axis.start.getFullYear(), axis.start.getMonth(), axis.start.getDate())) / 86_400_000);
}
export function windowToBar(start: Date, end: Date, axis: Axis) {
  const s = dayIndex(start, axis);
  const e = dayIndex(end, axis);
  const left = Math.max(0, s);
  const right = Math.min(axis.days - 1, e);
  if (right < 0 || left >= axis.days) return null;
  return { left: left / axis.days * 100, width: Math.max(1, (right - left + 1) / axis.days * 100) };
}
export function deadlineToDiamond(deadline: Date, axis: Axis) {
  const i = dayIndex(deadline, axis);
  if (i < 0 || i >= axis.days) return null;
  return ((i + 1) / axis.days) * 100;
}
export function packRows(items: { start: number; end: number }[]) {
  const ends: number[] = [];
  return items.map((item) => {
    let row = ends.findIndex((end) => end < item.start);
    if (row < 0) { row = ends.length; ends.push(item.end); } else ends[row] = item.end;
    return { ...item, row };
  });
}
export function packDeadlineLabels(days: number[]) {
  return packRows(days.map((day) => ({ start: day, end: day + 4 })));
}
export function taskKind(fields: StoredFields): "window" | "deadline" | "none" {
  if (typeof fields.windowStart === "string" && typeof fields.windowEnd === "string") return "window";
  if (typeof fields.deadline === "string") return "deadline";
  return "none";
}
export function classifyForLane(branchFields: StoredFields, mainFields: StoredFields): "same" | "changed" | "new" {
  if (Object.keys(mainFields).length === 0) return "new";
  const keys = new Set([...Object.keys(branchFields), ...Object.keys(mainFields)]);
  for (const key of keys) if (JSON.stringify(branchFields[key]) !== JSON.stringify(mainFields[key])) return "changed";
  return "same";
}
