import { useMemo, useState } from "react";
import type { BranchDto, PlanFieldsInput, PlanTaskDto, ProjectDto } from "@phrenia/shared";
import { ApiError } from "./api";
import { makeAxis, classifyForLane, dayIndex, deadlineToDiamond, packDeadlineLabels, packRows, taskKind, windowToBar } from "./timeline/layout";
import { parsePlannedTime, plannedTimeText } from "./timeline/plannedTime";
import { parseQuickAdd } from "./timeline/quickAdd";
import { useBranches, useCommitBranch, useCreateBranch, useHistory, usePlan } from "./queries";

const dateOnly = (value: string) => {
  const [y, m, d] = value.slice(0, 10).split("-").map(Number);
  return new Date(y!, m! - 1, d!, 12);
};

function Lane({
  projectId, branch, workingId, setWorkingId, axis, mainTasks, selectedId, onSelect,
}: {
  projectId: string;
  branch: BranchDto;
  workingId: string | null;
  setWorkingId: (id: string) => void;
  axis: ReturnType<typeof makeAxis>;
  mainTasks: PlanTaskDto[];
  selectedId: string | null;
  onSelect: (task: PlanTaskDto) => void;
}) {
  const plan = usePlan(projectId, branch.id);
  if (plan.isPending) return <div className="lane"><div /><div className="track dim">loading plan...</div></div>;
  if (plan.isError) return <div className="lane"><div /><div className="track err">cannot reach the server</div></div>;

  const mainById = new Map(mainTasks.map((x) => [x.task.id, x.fields]));
  const windowItems = plan.data.tasks.map((x) => {
    const f = x.fields;
    if (typeof f.windowStart !== "string" || typeof f.windowEnd !== "string") return null;
    const start = dateOnly(f.windowStart);
    const end = dateOnly(f.windowEnd);
    const s = Math.round((Date.UTC(start.getFullYear(), start.getMonth(), start.getDate()) - Date.UTC(axis.start.getFullYear(), axis.start.getMonth(), axis.start.getDate())) / 86_400_000);
    const e = Math.round((Date.UTC(end.getFullYear(), end.getMonth(), end.getDate()) - Date.UTC(axis.start.getFullYear(), axis.start.getMonth(), axis.start.getDate())) / 86_400_000);
    return { task: x, start: s, end: e };
  }).filter((x): x is { task: PlanTaskDto; start: number; end: number } => x !== null);
  const packed = packRows(windowItems.map((x) => ({ start: x.start, end: x.end })));
  const deadlineItems = plan.data.tasks
    .filter((x) => typeof x.fields.deadline === "string" && !(typeof x.fields.windowStart === "string" && typeof x.fields.windowEnd === "string"))
    .map((x) => ({ task: x, day: dayIndex(dateOnly(x.fields.deadline as string), axis) }))
    .filter((x) => x.day >= 0 && x.day < axis.days);
  const deadlinePacked = packDeadlineLabels(deadlineItems.map((x) => x.day));
  const deadlineRows = deadlinePacked.length ? Math.max(...deadlinePacked.map((x) => x.row + 1)) : 0;
  const windowRows = packed.length ? Math.max(...packed.map((x) => x.row + 1)) : 0;
  const rowCount = Math.max(1, deadlineRows + windowRows);

  return (
    <div className="lane">
      <div className="lane-label">
        <button type="button" aria-pressed={workingId === branch.id} onClick={() => setWorkingId(branch.id)}>
          <span className="lane-dot" />{branch.name}
        </button>
        <div className="lane-meta">
          {workingId === branch.id ? "editing here · " : ""}
          head {branch.headShort} · {branch.commitCount} {branch.commitCount === 1 ? "commit" : "commits"}
        </div>
      </div>
      <div className="track" style={{ height: `${Math.max(76, rowCount * 36 + 28)}px` }}>
        <div className="today-line" style={{ left: `${axis.todayIndex / axis.days * 100}%` }} />
        {plan.data.tasks.map((x) => {
          if (taskKind(x.fields) === "none") return null;
          const kind = classifyForLane(x.fields, mainById.get(x.task.id) ?? {});
          const common = { "aria-label": `${x.task.title}, ${branch.name}`, onClick: () => onSelect(x) };
          if (typeof x.fields.windowStart === "string" && typeof x.fields.windowEnd === "string") {
            const bar = windowToBar(dateOnly(x.fields.windowStart), dateOnly(x.fields.windowEnd), axis);
            if (!bar) return null;
            const row = packed.find((_, i) => windowItems[i]?.task.task.id === x.task.id)?.row ?? 0;
            return <button key={x.task.id} {...common} type="button" className={`timeline-bar ${kind}${selectedId === x.task.id ? " selected" : ""}`} style={{ left: `${bar.left}%`, width: `${bar.width}%`, top: `${8 + deadlineRows * 36 + row * 36}px` }}>{x.task.title}</button>;
          }
          if (typeof x.fields.deadline === "string") {
            const left = deadlineToDiamond(dateOnly(x.fields.deadline), axis);
            if (left == null) return null;
            const row = deadlinePacked.find((_, i) => deadlineItems[i]?.task.task.id === x.task.id)?.row ?? 0;
            return <button key={x.task.id} {...common} type="button" className={`deadline-button${selectedId === x.task.id ? " selected" : ""}`} style={{ left: `${left}%`, top: `${8 + row * 36}px` }}><span className="deadline-diamond" /><span>{x.task.title}</span></button>;
          }
          return null;
        })}
      </div>
    </div>
  );
}

export default function TimelinePage({ project }: { project: ProjectDto }) {
  const branches = useBranches(project.id);
  const [workingId, setWorkingId] = useState<string | null>(null);
  const [range, setRange] = useState<2 | 4 | 8>(4);
  const [showAll, setShowAll] = useState(false);
  const [quick, setQuick] = useState("");
  const [quickErrors, setQuickErrors] = useState<string[]>([]);
  const [branchOpen, setBranchOpen] = useState(false);
  const [branchName, setBranchName] = useState("");
  const [branchFrom, setBranchFrom] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Record<string, unknown>>({});
  const [refused, setRefused] = useState<{ message: string } | null>(null);

  const list = branches.data ?? [];
  const sorted = useMemo(() => {
    const main = list.filter((b) => b.isMain);
    const rest = list.filter((b) => !b.isMain).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return [...main, ...rest];
  }, [list]);
  const working = sorted.find((b) => b.id === workingId) ?? sorted[0];
  const plan = usePlan(project.id, working?.id);
  const history = useHistory(project.id, working?.id);
  const commit = useCommitBranch(project.id, working?.id ?? "");
  const createBranch = useCreateBranch(project.id);
  const axis = makeAxis(new Date(), range);

  const main = sorted.find((b) => b.isMain);
  const mainPlan = usePlan(project.id, main?.id);
  const mainTasks = mainPlan.data?.tasks ?? [];

  if (branches.isPending) return <div role="status" className="dim">loading the plan...</div>;
  if (branches.isError) return <div className="warn" role="alert"><div className="err-title">cannot reach the server</div><div className="dim">check that the API is running, then try again.</div></div>;

  function selectTask(task: PlanTaskDto) {
    setSelectedId(task.task.id);
    setDraft({
      windowStart: typeof task.fields.windowStart === "string" ? task.fields.windowStart : "",
      windowEnd: typeof task.fields.windowEnd === "string" ? task.fields.windowEnd : "",
      deadline: typeof task.fields.deadline === "string" ? task.fields.deadline : "",
      plannedMinutes: plannedTimeText(task.fields.plannedMinutes as number | undefined),
      storyPoints: typeof task.fields.storyPoints === "number" ? String(task.fields.storyPoints) : "",
      priority: typeof task.fields.priority === "string" ? task.fields.priority : "none",
    });
  }

  async function quickSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!working) return;
    const parsed = parseQuickAdd(quick, new Date());
    setQuickErrors(parsed.errors);
    if (parsed.errors.length) return;
    await commit.mutateAsync({
      baseCommitId: working.headCommitId,
      changes: [{ op: "add_task", title: parsed.title, fields: parsed.fields }],
    }).then(() => setQuick("")).catch((error) => {
      if (error instanceof ApiError && error.status === 412) setRefused({ message: "someone saved a newer version first" });
    });
  }

  async function saveSelected() {
    if (!working || !plan.data || !selectedId) return;
    const original = plan.data.tasks.find((x) => x.task.id === selectedId);
    if (!original) return;
    const fields: PlanFieldsInput = {};
    const setField = (key: keyof PlanFieldsInput, next: PlanFieldsInput[keyof PlanFieldsInput], before: PlanFieldsInput[keyof PlanFieldsInput]) => {
      if (JSON.stringify(next) !== JSON.stringify(before)) (fields as Record<string, unknown>)[key] = next;
    };
    setField("windowStart", draft.windowStart ? String(draft.windowStart) : null, typeof original.fields.windowStart === "string" ? original.fields.windowStart : null);
    setField("windowEnd", draft.windowEnd ? String(draft.windowEnd) : null, typeof original.fields.windowEnd === "string" ? original.fields.windowEnd : null);
    setField("deadline", draft.deadline ? String(draft.deadline) : null, typeof original.fields.deadline === "string" ? original.fields.deadline : null);
    const minutes = draft.plannedMinutes ? parsePlannedTime(String(draft.plannedMinutes)) : null;
    setField("plannedMinutes", minutes, typeof original.fields.plannedMinutes === "number" ? original.fields.plannedMinutes : null);
    if (project.useStoryPoints) {
      const points = draft.storyPoints === "" ? null : Number(draft.storyPoints);
      setField("storyPoints", points, typeof original.fields.storyPoints === "number" ? original.fields.storyPoints : null);
    }
    setField("priority", draft.priority === "none" ? null : draft.priority as "p1" | "p2" | "p3", typeof original.fields.priority === "string" ? original.fields.priority : null);
    if (Object.keys(fields).length === 0) return;
    await commit.mutateAsync({
      baseCommitId: working.headCommitId,
      message: String(draft.whatChanged ?? "").trim() || undefined,
      changes: [{ op: "set_fields", taskId: selectedId, fields }],
    }).catch((error) => {
      if (error instanceof ApiError && error.status === 412) setRefused({ message: "someone saved a newer version first" });
    });
  }

  async function removeSelected() {
    if (!working || !selectedId) return;
    await commit.mutateAsync({ baseCommitId: working.headCommitId, changes: [{ op: "remove_from_plan", taskId: selectedId }] }).then(() => setSelectedId(null));
  }

  async function createNewBranch(e: React.FormEvent) {
    e.preventDefault();
    const created = await createBranch.mutateAsync({ name: branchName, description: "", fromCommitId: branchFrom || undefined });
    setWorkingId(created.id);
    setBranchOpen(false);
    setBranchName("");
  }

  const visible = showAll ? sorted : sorted.slice(0, 4);
  const selected = plan.data?.tasks.find((x) => x.task.id === selectedId);
  const noDates = plan.data?.tasks.filter((x) => taskKind(x.fields) === "none") ?? [];
  const startLabel = axis.start.toLocaleDateString("en-US", { day: "2-digit", month: "short" });
  const end = new Date(axis.start); end.setDate(end.getDate() + axis.days - 1);
  const endLabel = end.toLocaleDateString("en-US", { day: "2-digit", month: "short" });
  const viewer = project.role === "viewer";

  return (
    <section className="timeline-page">
      <form className="quick-add" onSubmit={quickSubmit}>
        <label htmlFor="timeline-quick-add">add a task to {working?.name ?? "main"}</label>
        <input id="timeline-quick-add" value={quick} onChange={(e) => setQuick(e.target.value)} disabled={viewer} placeholder="type a task and hit enter... (e.g. finish calc pset #12/10 ~3h !p1)" />
        <div className="hint">#12/14 deadline &nbsp; #12/10-12/14 window &nbsp; #mon #today #tmrw &nbsp; ~3h estimate &nbsp; !p1 priority</div>
        {quickErrors.map((error) => <div className="err" role="alert" key={error}>{error}</div>)}
      </form>
      {viewer && <div className="viewer-note">you can view this plan but not change it. ask an owner for the editor role.</div>}
      {refused && <div className="warn" role="alert"><div className="err-title">{working?.name ?? "This branch"} changed since you opened it</div><div className="dim">{refused.message}. nothing was lost on either side.</div><div className="button-row"><button type="button" onClick={() => { setRefused(null); setSelectedId(null); branches.refetch(); plan.refetch(); history.refetch(); }}>show the latest</button><button type="button" onClick={() => setRefused(null)}>keep my edit open</button></div></div>}

      <div className="timeline-toolbar"><span className="dim">timeline</span><span className="toolbar-space" /><a className="button-link" href="#/planner">ask AI</a><span className="dim small">{startLabel} — {endLabel}</span><div className="range-control" role="group" aria-label="Range">{([2, 4, 8] as const).map((n) => <button key={n} type="button" aria-pressed={range === n} onClick={() => setRange(n)}>{n} weeks</button>)}</div>{working && !working.isMain && <button type="button" onClick={() => { window.location.hash = `#/merge/${working.id}/${main?.id ?? ""}`; }}>compare</button>}<button type="button" disabled={viewer} onClick={() => setBranchOpen(true)}>+ branch</button></div>

      <div className="timeline-lanes">
        <div className="lane axis-lane"><div /><div className="axis-track">{[0, 0.25, 0.5, 0.75].map((p) => { const d = new Date(axis.start); d.setDate(d.getDate() + Math.round(axis.days * p)); return <span key={p} style={{ left: `${p * 100}%` }}>{d.toLocaleDateString("en-US", { day: "numeric", month: "short" }).toLowerCase()}</span>; })}</div></div>
        {visible.map((b) => <Lane key={b.id} projectId={project.id} branch={b} workingId={working?.id ?? null} setWorkingId={setWorkingId} axis={axis} mainTasks={mainTasks} selectedId={selectedId} onSelect={selectTask} />)}
      </div>
      {sorted.length > 4 && <button type="button" className="lnk" onClick={() => setShowAll((v) => !v)}>{showAll ? "show fewer branches" : "show more branches"}</button>}
      <div className="legend">grey bars match main. coloured bars changed on this branch, dashed bars exist only here. tasks without dates sit in a row under the lanes.</div>

      {noDates.length > 0 && <div className="no-dates"><div className="dim small">no dates yet on {working?.name} · pick one to give it a window or a deadline</div><div className="chip-row">{noDates.map((x) => <button type="button" key={x.task.id} onClick={() => selectTask(x)}>{x.task.title}</button>)}</div></div>}

      <div className="timeline-edit-grid">
        {branchOpen && <form className="box pad" onSubmit={createNewBranch}><div className="editor-title">new branch</div><div className="field"><label htmlFor="branch-name">name</label><input id="branch-name" value={branchName} onChange={(e) => setBranchName(e.target.value)} placeholder="e.g. exam-week" /></div><div className="field"><label htmlFor="branch-from">start from</label><select id="branch-from" value={branchFrom} onChange={(e) => setBranchFrom(e.target.value)}><option value="">{main?.name ?? "main"}, as it is now ({main?.headShort ?? ""})</option>{sorted.filter((b) => b.id !== main?.id).map((b) => <option value={b.headCommitId} key={b.id}>{b.name}, as it is now ({b.headShort})</option>)}</select></div><div className="button-row"><button type="submit" disabled={createBranch.isPending}>create branch</button><button type="button" onClick={() => setBranchOpen(false)}>cancel</button></div>{createBranch.isError && <div className="err" role="alert">{(createBranch.error as ApiError).detail ?? createBranch.error.message}</div>}</form>}
        {selected && <div className="box pad task-editor"><div className="editor-title">{selected.task.title}</div><div className="editor-fields"><div className="field"><label htmlFor="window-start">window starts</label><input id="window-start" type="date" value={String(draft.windowStart ?? "")} onChange={(e) => setDraft((d) => ({ ...d, windowStart: e.target.value }))} /></div><div className="field"><label htmlFor="window-end">window ends</label><input id="window-end" type="date" value={String(draft.windowEnd ?? "")} onChange={(e) => setDraft((d) => ({ ...d, windowEnd: e.target.value }))} /></div><div className="field"><label htmlFor="deadline">deadline</label><input id="deadline" type="date" value={String(draft.deadline ?? "")} onChange={(e) => setDraft((d) => ({ ...d, deadline: e.target.value }))} /></div><div className="field"><label htmlFor="planned-time">planned time</label><input id="planned-time" value={String(draft.plannedMinutes ?? "")} onChange={(e) => setDraft((d) => ({ ...d, plannedMinutes: e.target.value }))} /></div>{project.useStoryPoints && <div className="field"><label htmlFor="story-points">story points</label><select id="story-points" value={String(draft.storyPoints ?? "")} onChange={(e) => setDraft((d) => ({ ...d, storyPoints: e.target.value }))}><option value="">none</option>{[1, 2, 3, 5, 8].map((points) => <option key={points} value={points}>{points}</option>)}</select></div>}<div className="field priority-field"><span className="lbl">priority</span><div className="priority-buttons">{["p1", "p2", "p3", "none"].map((p) => <button key={p} type="button" aria-pressed={draft.priority === p} onClick={() => setDraft((d) => ({ ...d, priority: p }))}>{p}</button>)}</div></div></div><div className="field"><label htmlFor="what-changed">what changed? (optional)</label><input id="what-changed" value={String(draft.whatChanged ?? "")} onChange={(e) => setDraft((d) => ({ ...d, whatChanged: e.target.value }))} /></div><div className="button-row"><button type="button" disabled={viewer || commit.isPending} onClick={saveSelected}>save to {working?.name}</button><button type="button" disabled={viewer} onClick={removeSelected}>remove from plan</button><button type="button" onClick={() => setSelectedId(null)}>close</button></div>{commit.isError && !refused && <div className="err" role="alert">{(commit.error as ApiError).detail ?? commit.error.message}</div>}</div>}
      </div>

      <div className="history-title">history · {working?.name}</div>
      <div className="box history">{history.isPending && <div role="status" className="dim">loading the plan...</div>}{history.data?.map((c) => <div className="history-row" key={c.id}><span className="dim history-date">{new Date(c.createdAt).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</span><span>{c.message}</span><span className="dim">{c.authorName} · {c.id.slice(-4)}</span></div>)}</div>
    </section>
  );
}
