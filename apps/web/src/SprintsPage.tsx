import { useState } from "react";
import type { ProjectDto, SprintDto } from "@phrenia/shared";
import { useBacklog, useCreateSprint, useSaveRetrospective, useSprintDetail, useUpdateSprint } from "./queries";

const asLocalInput = (date: Date) => {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
};

export default function SprintsPage({ project }: { project: ProjectDto }) {
  const backlog = useBacklog(project.id);
  const sprints = backlog.data?.sprints ?? [];
  const [selectedId, setSelectedId] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [goal, setGoal] = useState("");
  const start = new Date();
  const end = new Date(start.getTime() + 13 * 86_400_000);
  const [startsAt, setStartsAt] = useState(asLocalInput(start));
  const [endsAt, setEndsAt] = useState(asLocalInput(end));
  const active = sprints.find((sprint) => sprint.id === (selectedId || sprints.find((item) => item.status === "active")?.id || sprints[0]?.id));
  const detail = useSprintDetail(project.id, active?.id);
  const create = useCreateSprint(project.id);
  const update = useUpdateSprint(project.id, active?.id ?? "");
  const saveRetro = useSaveRetrospective(project.id, active?.id ?? "");
  const [retroText, setRetroText] = useState<string | null>(null);

  const createSprint = async (event: React.FormEvent) => {
    event.preventDefault();
    await create.mutateAsync({
      name, goal, startsAt: new Date(startsAt).toISOString(), endsAt: new Date(endsAt).toISOString(),
    });
    setName(""); setGoal(""); setCreateOpen(false);
  };
  const setStatus = (status: SprintDto["status"]) => {
    if (!active) return;
    update.mutate({ version: active.version, patch: { status } });
  };
  const saveRetrospective = () => {
    if (!active) return;
    saveRetro.mutate({ version: active.version, patch: { retrospective: retroText ?? active.retrospective } });
    setRetroText(null);
  };

  if (backlog.isPending) return <p role="status" className="dim">loading sprints...</p>;
  if (backlog.isError) return <p role="alert" className="err">Could not load sprints: {backlog.error.message}</p>;

  return (
    <div className="sprints-page">
      {!project.useSprints && <p className="viewer-note">Sprints are off for this project. Turn them on in Settings to create sprint scope.</p>}
      <div className="sprints-toolbar"><span className="dim">sprints</span><span className="toolbar-space" />
        <button type="button" disabled={!project.useSprints} onClick={() => setCreateOpen((open) => !open)}>+ new sprint</button>
      </div>
      {createOpen && <form className="box pad sprint-create" onSubmit={createSprint}>
        <div className="field"><label htmlFor="sprint-name">name</label><input id="sprint-name" value={name} onChange={(event) => setName(event.target.value)} required maxLength={60} /></div>
        <div className="field"><label htmlFor="sprint-goal">goal</label><input id="sprint-goal" value={goal} onChange={(event) => setGoal(event.target.value)} maxLength={500} /></div>
        <div className="field"><label htmlFor="sprint-start">starts</label><input id="sprint-start" type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} required /></div>
        <div className="field"><label htmlFor="sprint-end">ends</label><input id="sprint-end" type="datetime-local" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} required /></div>
        <div className="button-row"><button type="submit" disabled={create.isPending}>create sprint</button><button type="button" onClick={() => setCreateOpen(false)}>cancel</button></div>
        {create.isError && <p role="alert" className="err">{create.error.message}</p>}
      </form>}
      {!active ? <div className="box pad"><p className="dim">no sprints yet.</p></div> : (
        <section>
          <div className="box sprint-current">
            <div className="sprint-header"><strong>{active.name}</strong><span className="dim small">{new Date(active.startsAt).toLocaleDateString()} — {new Date(active.endsAt).toLocaleDateString()}</span>
              <span className="toolbar-space" />
              <label className="sr-only" htmlFor="sprint-status">Sprint status</label>
              <select id="sprint-status" value={active.status} disabled={update.isPending}
                onChange={(event) => setStatus(event.target.value as SprintDto["status"])}>
                <option value="planned">planned</option><option value="active">active</option><option value="completed">completed</option>
              </select>
            </div>
            <p className="dim small">goal: {active.goal || "not set"} · {active.taskCount} tasks · {project.useStoryPoints ? `${active.storyPoints} pts` : "task count only"}</p>
            {detail.data && <div className="sprint-task-list">
              {detail.data.tasks.filter((item) => !item.removedAt).map((item) => (
                <div className="sprint-task-row" key={`${item.task.id}-${item.addedAt}`}>
                  <span>{item.task.title}</span><span className="dim small">{item.fields.windowStart ?? "no window"}{item.fields.deadline ? ` · due ${String(item.fields.deadline).slice(0, 10)}` : ""}</span>
                  <span className="dim small">{item.status.replace("_", " ")}{project.useStoryPoints ? ` · ${item.storyPointsAtScope ?? 0} pts` : ""}</span>
                </div>
              ))}
              {!detail.data.tasks.some((item) => !item.removedAt) && <p className="dim small">no tasks in this sprint scope. Add them from Backlog.</p>}
            </div>}
            {detail.data && <SprintSchedule startsAt={active.startsAt} endsAt={active.endsAt} tasks={detail.data.tasks} />}
            {detail.isError && <p role="alert" className="err">{detail.error.message}</p>}
          </div>
          {detail.data && <section className="sprint-report">
            <h2 className="h">burndown</h2>
            <div className="box pad">
              <Burndown points={detail.data.burndown} useStoryPoints={project.useStoryPoints} />
              <p className="dim small">{detail.data.burndown.at(-1)?.tasksRemaining ?? 0} tasks remaining · {detail.data.burndown.at(-1)?.storyPointsRemaining ?? 0} points remaining</p>
              <h3 className="h small">scope history</h3>
              {detail.data.scopeChanges.map((change, index) => <div className="scope-history-row" key={`${change.taskId}-${change.action}-${index}`}>
                {change.action === "add" ? "added" : "removed"} {change.title} · {new Date(change.occurredAt).toLocaleDateString()}
              </div>)}
              {!detail.data.scopeChanges.length && <p className="dim small">scope has not changed.</p>}
            </div>
          </section>}
          <section className="sprint-retro">
            <h2 className="h">retrospective</h2>
            <div className="box pad">
              <label className="sr-only" htmlFor="sprint-retro">Retrospective notes</label>
              <textarea id="sprint-retro" rows={4} maxLength={4000} value={retroText ?? active.retrospective}
                onChange={(event) => setRetroText(event.target.value)} placeholder="what went well, what didn't, what to change?" />
              <div className="button-row"><button type="button" disabled={saveRetro.isPending || retroText === null} onClick={saveRetrospective}>save retrospective</button></div>
              {saveRetro.isError && <p role="alert" className="err">{saveRetro.error.message}</p>}
            </div>
          </section>
        </section>
      )}
      <section>
        <h2 className="h">history</h2>
        <div className="box sprint-history">
          {sprints.filter((sprint) => sprint.id !== active?.id).map((sprint) => <details key={sprint.id}>
            <summary><strong>{sprint.name}</strong><span className="dim"> · {new Date(sprint.startsAt).toLocaleDateString()} — {new Date(sprint.endsAt).toLocaleDateString()}</span>
              <span className="dim"> · {sprint.taskCount} tasks · {project.useStoryPoints ? `${sprint.storyPoints} pts` : sprint.status}</span></summary>
            <button type="button" onClick={() => setSelectedId(sprint.id)}>open sprint</button>
            <p className="dim small">{sprint.retrospective || "no retrospective yet"}</p>
          </details>)}
          {sprints.length <= 1 && <p className="dim small">completed sprints will appear here.</p>}
        </div>
      </section>
    </div>
  );
}

function SprintSchedule({ startsAt, endsAt, tasks }: {
  startsAt: string;
  endsAt: string;
  tasks: { task: { id: string; title: string }; fields: Record<string, string | number | boolean | string[]>; status: string; removedAt: string | null }[];
}) {
  const start = utcDay(startsAt);
  const end = utcDay(endsAt);
  const days = Math.max(1, Math.floor((end - start) / 86_400_000) + 1);
  const visible = tasks.filter((task) => !task.removedAt);
  const ticks = [...new Set([0, Math.round((days - 1) * 0.214), Math.round((days - 1) * 0.429),
    Math.round((days - 1) * 0.643), Math.round((days - 1) * 0.857), days - 1])];
  const dayCells = Array.from({ length: days }, (_, index) => {
    const weekday = new Date(start + index * 86_400_000).getUTCDay();
    return <span key={index} className={weekday === 0 || weekday === 6 ? "weekend" : undefined} />;
  });
  return (
    <div className="sprint-schedule" role="region" aria-label="Sprint schedule" tabIndex={0}>
      <div className="sprint-schedule-row sprint-schedule-axis">
        <span />
        <div className="sprint-schedule-track sprint-schedule-axis-track">
          <div className="sprint-schedule-days" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${days}, minmax(0, 1fr))` }}>{dayCells}</div>
          {ticks.map((index) => <span key={index} className="sprint-schedule-tick" style={{ left: `${days === 1 ? 0 : index / (days - 1) * 100}%` }}>
            {new Date(start + index * 86_400_000).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" })}
          </span>)}
        </div>
      </div>
      {visible.map((item) => {
        const deadline = typeof item.fields.deadline === "string" ? item.fields.deadline : null;
        const firstDate = typeof item.fields.windowStart === "string" ? item.fields.windowStart : deadline;
        const lastDate = typeof item.fields.windowEnd === "string" ? item.fields.windowEnd : deadline ?? firstDate;
        const first = firstDate ? Math.max(0, Math.floor((utcDay(firstDate) - start) / 86_400_000)) : null;
        const last = lastDate ? Math.min(days - 1, Math.floor((utcDay(lastDate) - start) / 86_400_000)) : null;
        const hasRange = first !== null && last !== null && first < days && last >= 0 && last >= first;
        const left = hasRange && first !== null ? first / days * 100 : 0;
        const width = hasRange && first !== null && last !== null ? (last - first + 1) / days * 100 : 0;
        return (
          <div className="sprint-schedule-row" key={item.task.id}>
            <span className="sprint-schedule-name">{item.task.title}</span>
            <div className="sprint-schedule-track" role="img" aria-label={hasRange ? `${item.task.title}, ${firstDate} to ${lastDate}` : `${item.task.title}, no dates in the main plan`}>
              <div className="sprint-schedule-days" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${days}, minmax(0, 1fr))` }}>{dayCells}</div>
              {hasRange ? <span className={`sprint-schedule-bar${deadline && !item.fields.windowStart ? " deadline" : ""}`}
                title={deadline ? `${item.task.title} · due ${deadline.slice(0, 10)}` : item.task.title}
                style={{ left: `${left}%`, width: `${width}%` }}>
                {deadline && !item.fields.windowStart ? "due" : <>
                  {typeof item.fields.plannedMinutes === "number" ? `${Math.floor(item.fields.plannedMinutes / 60)}h` : ""}
                  {deadline ? ` · due ${deadline.slice(0, 10)}` : ""}
                </>}
              </span> : <span className="sprint-schedule-undated">no dates in main plan · {item.status.replace("_", " ")}</span>}
            </div>
          </div>
        );
      })}
      {!visible.length && <p className="dim small">No tasks in the schedule yet.</p>}
    </div>
  );
}

function utcDay(value: string): number {
  const day = value.slice(0, 10);
  const [year, month, date] = day.split("-").map(Number);
  return Date.UTC(year ?? 1970, (month ?? 1) - 1, date ?? 1);
}

function Burndown({ points, useStoryPoints }: {
  points: { date: string; tasksRemaining: number; storyPointsRemaining: number; tasksScope: number; storyPointsScope: number }[];
  useStoryPoints: boolean;
}) {
  if (!points.length) return <p className="dim small">No sprint days to chart.</p>;
  const value = (point: typeof points[number]) => useStoryPoints ? point.storyPointsRemaining : point.tasksRemaining;
  const maximum = Math.max(1, ...points.map(value));
  const width = 300;
  const height = 100;
  const polyline = points.map((point, index) => `${points.length === 1 ? width / 2 : 10 + (index / (points.length - 1)) * (width - 20)},${height - 10 - (value(point) / maximum) * (height - 20)}`).join(" ");
  const label = useStoryPoints ? "Burndown in story points" : "Burndown in task count";
  return <svg className="sprint-burndown" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
    <line x1="10" y1="10" x2="10" y2={height - 10} stroke="currentColor" />
    <line x1="10" y1={height - 10} x2={width - 10} y2={height - 10} stroke="currentColor" />
    <polyline points={polyline} fill="none" stroke="#1b1b24" strokeWidth="2" />
    <text x="12" y="12" fontSize="10" fontFamily="monospace">{maximum}</text>
    <text x="12" y={height - 2} fontSize="10" fontFamily="monospace">{points[0]?.date}</text>
    <text x={width - 50} y={height - 2} fontSize="10" fontFamily="monospace">{points.at(-1)?.date}</text>
  </svg>;
}
