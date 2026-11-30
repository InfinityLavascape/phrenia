export function parsePlannedTime(text: string): number | null {
  const value = text.trim().toLowerCase();
  const hours = /^(\d+(?:\.\d+)?)h$/.exec(value);
  if (hours) return Math.round(Number(hours[1]) * 60);
  const minutes = /^(\d+)m$/.exec(value);
  return minutes ? Number(minutes[1]) : null;
}
export function plannedTimeText(minutes: number | null | undefined): string {
  if (minutes == null) return "";
  if (minutes % 60 === 0) return `${minutes / 60}h`;
  return `${minutes}m`;
}
