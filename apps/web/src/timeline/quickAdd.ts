import type { PlanFieldsInput } from "@phrenia/shared";

export interface QuickAddResult {
  title: string;
  fields: PlanFieldsInput;
  errors: string[];
}

const atDay = (today: Date, offset: number) => {
  const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
  d.setHours(12, 0, 0, 0);
  return d;
};
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const monthDay = (s: string) => /^(\d{1,2})\/(\d{1,2})$/.exec(s);
const resolveMonthDay = (m: number, d: number, today: Date) => {
  let value = new Date(today.getFullYear(), m - 1, d, 12);
  if ((today.getTime() - value.getTime()) / 86_400_000 > 60) value = new Date(today.getFullYear() + 1, m - 1, d, 12);
  return value;
};
const weekdays = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

export function parseQuickAdd(input: string, today: Date): QuickAddResult {
  const fields: PlanFieldsInput = {};
  const errors: string[] = [];
  let title = input;

  for (const token of input.match(/(?:^|\s)@\S+/gi) ?? []) title = title.replace(token.trim(), "").replace(/\s+/g, " ").trim();
  if (/(?:^|\s)@[^\s]+/i.test(input)) errors.push("people can be assigned once members exist");

  const hashTokens = input.match(/#[^\s]+/gi) ?? [];
  for (const raw of hashTokens) {
    const token = raw.slice(1).toLowerCase();
    title = title.replace(raw, "").replace(/\s+/g, " ").trim();
    let parsed = false;

    if (token === "today") { fields.deadline = iso(atDay(today, 0)); parsed = true; }
    else if (token === "tmrw") { fields.deadline = iso(atDay(today, 1)); parsed = true; }
    else {
      const range = /^([a-z]+)-([a-z]+)$/.exec(token);
      if (range && weekdays.includes(range[1] as typeof weekdays[number]) && weekdays.includes(range[2] as typeof weekdays[number])) {
        const next = (name: string) => {
          const target = weekdays.indexOf(name as typeof weekdays[number]);
          const cur = today.getDay();
          return atDay(today, (target - cur + 7) % 7);
        };
        const start = next(range[1]!);
        const fridayIndex = weekdays.indexOf(range[2] as typeof weekdays[number]);
        let end = atDay(today, (fridayIndex - today.getDay() + 7) % 7);
        if (end < start) end = atDay(today, (fridayIndex - today.getDay() + 7) % 7 + 7);
        fields.windowStart = iso(start);
        fields.windowEnd = iso(end);
        parsed = true;
      } else if (/^([a-z]{3})$/.test(token) && weekdays.includes(token as typeof weekdays[number])) {
        const target = weekdays.indexOf(token as typeof weekdays[number]);
        fields.deadline = iso(atDay(today, (target - today.getDay() + 7) % 7));
        parsed = true;
      } else {
        const window = /^(\d{1,2})\/(\d{1,2})-(\d{1,2})(?:\/(\d{1,2}))?$/.exec(token);
        const deadline = monthDay(token);
        if (window) {
          const start = resolveMonthDay(Number(window[1]), Number(window[2]), today);
          const endMonth = window[4] ? Number(window[1]) : Number(window[1]);
          const endDay = window[4] ? Number(window[4]) : Number(window[3]);
          const end = resolveMonthDay(window[4] ? endMonth : Number(window[1]), endDay, today);
          fields.windowStart = iso(start);
          fields.windowEnd = iso(end);
          parsed = true;
        } else if (deadline) {
          fields.deadline = iso(resolveMonthDay(Number(deadline[1]), Number(deadline[2]), today));
          parsed = true;
        } else if (/^(\d{1,2})\/(\d{1,2})-(\d{1,2})\/(\d{1,2})$/.exec(token)) {
          const m = /^(\d{1,2})\/(\d{1,2})-(\d{1,2})\/(\d{1,2})$/.exec(token)!;
          fields.windowStart = iso(resolveMonthDay(Number(m[1]), Number(m[2]), today));
          fields.windowEnd = iso(resolveMonthDay(Number(m[3]), Number(m[4]), today));
          parsed = true;
        }
      }
    }
    if (!parsed) errors.push(`unreadable shorthand: #${token}`);
  }

  for (const raw of input.match(/~\S+/gi) ?? []) {
    const token = raw.slice(1).toLowerCase();
    title = title.replace(raw, "").replace(/\s+/g, " ").trim();
    const hours = /^(\d+(?:\.\d+)?)h$/.exec(token);
    const minutes = /^(\d+)m$/.exec(token);
    if (hours) fields.plannedMinutes = Math.round(Number(hours[1]) * 60);
    else if (minutes) fields.plannedMinutes = Number(minutes[1]);
    else errors.push(`unreadable shorthand: ~${token}`);
  }

  for (const raw of input.match(/!\S+/gi) ?? []) {
    const token = raw.slice(1).toLowerCase();
    title = title.replace(raw, "").replace(/\s+/g, " ").trim();
    if (/^p[1-3]$/.test(token)) fields.priority = token as "p1" | "p2" | "p3";
    else errors.push(`unreadable shorthand: !${token}`);
  }

  if (fields.windowStart && fields.windowEnd && fields.windowEnd < fields.windowStart)
    errors.push("window end is before window start");
  if (!title.trim()) errors.push("Give the task a title");
  else if (title.trim().length > 120) errors.push("Use 120 characters or fewer");
  return { title: title.trim(), fields, errors };
}
