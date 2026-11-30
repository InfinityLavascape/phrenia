import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { applyResolutions, conflictKey, findSchedulingConflicts, threeWayMerge, type Plan, type Resolutions, type SchedulingWarning } from "../src/index";

interface Scenario { title: string; ourLabel: string; theirLabel: string; names: Record<string, string>; base: Plan; ours: Plan; theirs: Plan }

const [name, sideArg] = process.argv.slice(2);
if (!name) { console.error("usage: pnpm scenario <name> [ours|theirs]   (names: exam-week, clean-merge, dependencies)"); process.exit(1); }
const side = sideArg === "theirs" ? "theirs" : "ours";
const s: Scenario = JSON.parse(readFileSync(fileURLToPath(new URL(`../scenarios/${name}.json`, import.meta.url)), "utf8"));
const n = (id: string) => s.names[id] ?? id;
const show = (v: unknown) => (v === undefined ? "(none)" : Array.isArray(v) ? `[${v.join(", ")}]` : String(v));

const r = threeWayMerge(s.base, s.ours, s.theirs);
console.log(`${s.title} (${s.theirLabel} into ${s.ourLabel})\n`);

const applied = r.incoming.filter((i) => i.status === "applied");
const byTask = new Map<string, string[]>();
for (const i of applied) byTask.set(i.taskId, [...(byTask.get(i.taskId) ?? []), i.kind === "changed" ? i.field! : i.kind]);
console.log(`combine automatically: ${byTask.size} task(s), ${applied.length} change(s) from ${s.theirLabel}`);
for (const [id, what] of byTask) console.log(`  ${n(id)}: ${what.join(", ")}`);

console.log(`\nneed your decision: ${r.conflicts.length}`);
for (const c of r.conflicts) {
  if (c.kind === "field") console.log(`  ${n(c.taskId)} · ${c.field}: ${s.ourLabel} ${show(c.ours)} · ${s.theirLabel} ${show(c.theirs)} (before: ${show(c.base)})`);
  else console.log(`  ${n(c.taskId)} · edited on ${c.deletedBy === "ours" ? s.theirLabel : s.ourLabel}, removed on ${c.deletedBy === "ours" ? s.ourLabel : s.theirLabel}`);
}

const choices: Resolutions = {};
for (const c of r.conflicts) choices[conflictKey(c)] = c.kind === "field" ? side : (c.deletedBy === side ? "delete" : "keep");
const result: Plan = applyResolutions(r, choices);
console.log(`\nresult when every conflict goes to ${side === "ours" ? s.ourLabel : s.theirLabel}:`);
for (const [id, t] of Object.entries(result)) console.log(`  ${n(id)}: ${Object.entries(t).map(([k, v]) => `${k}=${show(v)}`).join("  ")}`);

const words = (w: SchedulingWarning): string => {
  const [a, b] = w.taskIds;
  switch (w.kind) {
    case "overlap": return `${n(a)} and ${n(b!)} overlap for ${w.assigneeId}`;
    case "after_deadline": return `${n(a)} is planned past its deadline`;
    case "before_dependency": return `${n(a)} starts before ${n(b!)} is done`;
    case "busy": return `${n(a)} clashes with a busy time of ${w.assigneeId}`;
    case "outside_sprint": return `${n(a)} is outside its sprint`;
  }
};
const warnings = findSchedulingConflicts(result);
console.log(`\nscheduling warnings after the merge (never fixed automatically): ${warnings.length}`);
for (const w of warnings) console.log(`  ${words(w)}`);
