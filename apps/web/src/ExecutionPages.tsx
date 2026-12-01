import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  EvidenceDto, PomodoroSessionDto, SubtaskDto, TaskStatus,
  type ProjectDto, type TaskStatus as TaskStatusValue,
} from "@phrenia/shared";
import { z } from "zod";
import { api, ApiError } from "./api";
import { useActivity, useEvidence, useExecutionTasks, usePomodoro, useSubtasks } from "./queries";

const STATUSES: TaskStatusValue[] = ["backlog", "planned", "in_progress", "review", "done"];

export function KanbanPage({ project }: { project: ProjectDto }) {
  const qc = useQueryClient();
  const tasks = useExecutionTasks(project.id);
  const [selected, setSelected] = useState<string>();
  const [error, setError] = useState("");

  useEffect(() => {
    const first = tasks.data?.[0]?.task.id;
    if (!selected && first) setSelected(first);
  }, [tasks.data, selected]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!tasks.data?.length) return;
      if (e.key === "j" || e.key === "k") {
        e.preventDefault();
        const index = tasks.data.findIndex((x) => x.task.id === selected);
        const next = e.key === "j" ? Math.min(tasks.data.length - 1, index + 1) : Math.max(0, index - 1);
        setSelected(tasks.data[next]?.task.id);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [tasks.data, selected]);

  async function move(taskId: string, status: TaskStatusValue, version: number) {
    setError("");
    try {
      await api(`/api/v1/projects/${project.id}/tasks/${taskId}/status`, z.object({
        taskId: z.string(), status: TaskStatus, version: z.number(), updatedAt: z.string(),
      }), { method: "PUT", json: { status }, ifMatch: version });
      await qc.invalidateQueries({ queryKey: ["execution", project.id] });
    } catch (e) {
      setError(e instanceof ApiError ? e.detail ?? e.title : "Could not move task");
    }
  }

  if (tasks.isPending) return <p role="status" className="dim">loading...</p>;
  if (tasks.isError) return <p role="alert" className="err">Could not load Kanban</p>;
  return (
    <div className="execution-page">
      {error && <p role="alert" className="err">{error}</p>}
      <div className="kanban-toolbar">
        <span className="dim">viewing</span>
        <span>project: {project.name}</span>
        <span className="dim toolbar-space">status is shared by all branches</span>
      </div>
      <div className="kanban-columns">
        {STATUSES.map((status) => {
          const cards = tasks.data.filter((x) => x.status === status);
          return (
            <section className="kanban-column" key={status} aria-label={status.replace("_", " ")}>
              <h2 className="kanban-heading">{status.replace("_", " ")} ({cards.length})</h2>
              {cards.map((item) => (
                <article className={`kanban-card${selected === item.task.id ? " selected" : ""}`} key={item.task.id}>
                  <button className="card-title" onClick={() => { setSelected(item.task.id); location.hash = `#/task/${item.task.id}`; }}>
                    {item.task.title}
                  </button>
                  <label className="status-select">
                    <span className="sr-only">Move {item.task.title}</span>
                    <select value={item.status} onChange={(e) => move(item.task.id, e.target.value as TaskStatusValue, item.version)}>
                      {STATUSES.map((s) => <option value={s} key={s}>{s.replace("_", " ")}</option>)}
                    </select>
                  </label>
                </article>
              ))}
            </section>
          );
        })}
      </div>
      <div className="kanban-help box small">j / k move between cards &nbsp; m move to status &nbsp; enter open task detail</div>
    </div>
  );
}

export function TaskDetailPage({ project, taskId }: { project: ProjectDto; taskId: string }) {
  const qc = useQueryClient();
  const tasks = useExecutionTasks(project.id);
  const subtasks = useSubtasks(project.id, taskId);
  const evidence = useEvidence(project.id, taskId);
  const task = tasks.data?.find((x) => x.task.id === taskId);
  const [subtaskTitle, setSubtaskTitle] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  async function setStatus(status: TaskStatusValue) {
    if (!task) return;
    setError("");
    try {
      await api(`/api/v1/projects/${project.id}/tasks/${taskId}/status`, z.object({
        taskId: z.string(), status: TaskStatus, version: z.number(), updatedAt: z.string(),
      }), { method: "PUT", json: { status }, ifMatch: task.version });
      await qc.invalidateQueries({ queryKey: ["execution", project.id] });
    } catch (e) {
      setError(e instanceof ApiError ? e.detail ?? e.title : "Could not change status");
    }
  }

  if (tasks.isPending || subtasks.isPending || evidence.isPending) return <p role="status" className="dim">loading...</p>;
  if (!task) return <p role="alert" className="err">Task not found</p>;
  const subtaskRows = subtasks.data ?? [];
  const evidenceRows = evidence.data ?? [];
  const complete = subtaskRows.filter((s) => s.completed).length;
  return (
    <div className="task-detail-layout">
      <div>
        <button className="lnk" onClick={() => { location.hash = "#/kanban"; }}>← kanban</button>
        <h1 className="task-detail-title">{task.task.title}</h1>
        {task.task.description && <p>{task.task.description}</p>}
        {error && <p role="alert" className="err">{error}</p>}
        <div className="status-buttons" role="group" aria-label="Status">
          {STATUSES.map((status) => <button key={status} aria-pressed={task.status === status} onClick={() => setStatus(status)}>{status.replace("_", " ")}</button>)}
        </div>
        <p className="dim small">status is shared by every branch</p>

        <h2 className="h">subtasks</h2>
        <p className="small dim">{complete} of {subtaskRows.length}</p>
        <div className="progress"><i style={{ width: `${subtaskRows.length ? complete / subtaskRows.length * 100 : 0}%` }} /></div>
        {subtaskRows.map((s) => (
          <SubtaskRow key={s.id} project={project} taskId={taskId} subtask={s} />
        ))}
        <form onSubmit={async (e) => {
          e.preventDefault();
          if (!subtaskTitle.trim()) return;
          try {
            await api(`/api/v1/projects/${project.id}/tasks/${taskId}/subtasks`, SubtaskDto, { method: "POST", json: { title: subtaskTitle } });
            setSubtaskTitle("");
            await qc.invalidateQueries({ queryKey: ["subtasks", project.id, taskId] });
          } catch (err) { setError(err instanceof ApiError ? err.detail ?? err.title : "Could not add subtask"); }
        }}>
          <label className="field"><span>add a subtask</span><input value={subtaskTitle} onChange={(e) => setSubtaskTitle(e.target.value)} placeholder="add a subtask and hit enter..." /></label>
        </form>

        <h2 className="h">evidence</h2>
        <form onSubmit={async (e) => {
          e.preventDefault();
          if (!note.trim()) return;
          try {
            await api(`/api/v1/projects/${project.id}/tasks/${taskId}/evidence`, EvidenceDto, { method: "POST", json: { text: note } });
            setNote("");
            await qc.invalidateQueries({ queryKey: ["evidence", project.id, taskId] });
          } catch (err) { setError(err instanceof ApiError ? err.detail ?? err.title : "Could not add evidence"); }
        }}>
          <label className="field"><span>progress note</span><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="add a note about what you did..." /></label>
        </form>
        {evidenceRows.map((e) => (
          <div className="evidence-row" key={e.id}><span className="chip">{e.kind}</span><span>{e.text}</span></div>
        ))}
      </div>
      <aside>
        <h2 className="h">time</h2>
        <div className="box pad small">
          <p><span className="dim">status</span><br />{task.status.replace("_", " ")}</p>
          <p><span className="dim">source</span><br />{task.task.source}</p>
        </div>
      </aside>
    </div>
  );
}

function SubtaskRow({ project, taskId, subtask }: { project: ProjectDto; taskId: string; subtask: z.infer<typeof SubtaskDto> }) {
  const qc = useQueryClient();
  const [checked, setChecked] = useState(subtask.completed);
  useEffect(() => setChecked(subtask.completed), [subtask.completed]);
  async function toggle() {
    const next = !checked;
    setChecked(next);
    try {
      await api(`/api/v1/projects/${project.id}/tasks/${taskId}/subtasks/${subtask.id}`, SubtaskDto, {
        method: "PATCH", json: { completed: next }, ifMatch: subtask.version,
      });
      await qc.invalidateQueries({ queryKey: ["subtasks", project.id, taskId] });
    } catch {
      setChecked(!next);
    }
  }
  return (
    <label className="subtask-row">
      <input type="checkbox" checked={checked} onChange={toggle} />
      <span className={checked ? "dim completed" : ""}>{subtask.title}</span>
      {subtask.estimatedMinutes != null && <span className="dim">{subtask.estimatedMinutes}m</span>}
    </label>
  );
}

export function PomodoroPage({ project }: { project: ProjectDto }) {
  const qc = useQueryClient();
  const current = usePomodoro(project.id);
  const tasks = useExecutionTasks(project.id);
  const [error, setError] = useState("");

  async function start() {
    setError("");
    const task = tasks.data?.[0]?.task;
    if (!task) { setError("Add a task before starting Pomodoro"); return; }
    try {
      await api(`/api/v1/projects/${project.id}/pomodoros/start`, PomodoroSessionDto, {
        method: "POST", json: { taskId: task.id, durationSeconds: 1500 },
        headers: { "idempotency-key": crypto.randomUUID() },
      });
      await qc.invalidateQueries({ queryKey: ["pomodoro", project.id] });
    } catch (e) { setError(e instanceof ApiError ? e.detail ?? e.title : "Could not start timer"); }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" && (e.target as HTMLElement).tagName !== "BUTTON") {
        e.preventDefault();
        if (!current.data) void start();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  async function action(name: "pause" | "resume" | "finish" | "cancel") {
    if (!current.data) return;
    try {
      await api(`/api/v1/projects/${project.id}/pomodoros/${current.data.id}/${name}`, PomodoroSessionDto, {
        method: "POST", json: {},
        ...(name === "finish" ? { headers: { "idempotency-key": crypto.randomUUID() } } : {}),
      });
      await qc.invalidateQueries({ queryKey: ["pomodoro", project.id] });
    } catch (e) { setError(e instanceof ApiError ? e.detail ?? e.title : `Could not ${name} timer`); }
  }

  const row = current.data;
  const mm = row ? Math.floor(row.remainingSeconds / 60).toString().padStart(2, "0") : "25";
  const ss = row ? (row.remainingSeconds % 60).toString().padStart(2, "0") : "00";
  const taskTitle = tasks.data?.find((x) => x.task.id === row?.taskId)?.task.title;
  return (
    <div className="pomodoro-page">
      {error && <p role="alert" className="err">{error}</p>}
      <div className="pomodoro-center" role="button" tabIndex={0} aria-label={row ? "Pomodoro running" : "Start the timer"} onClick={() => { if (!row) void start(); }} onKeyDown={(e) => { if (e.key === "Enter" && !row) void start(); }}>
        <div className="dim">{taskTitle ?? "no active task"}</div>
        <div className="pomodoro-time">{mm}:{ss}</div>
        <div className="dim small">{row ? row.state : "click anywhere or press space to start"}</div>
      </div>
      {row && (
        <div className="pomodoro-actions">
          {row.state === "running" && <button onClick={() => void action("pause")}>pause</button>}
          {row.state === "paused" && <button onClick={() => void action("resume")}>resume</button>}
          <button onClick={() => void action("finish")}>finish</button>
          <button onClick={() => void action("cancel")}>cancel</button>
        </div>
      )}
    </div>
  );
}

export function ActivityPage({ project }: { project: ProjectDto }) {
  const qc = useQueryClient();
  const [cursor, setCursor] = useState<string>();
  const data = useActivity(project.id, cursor);
  async function markRead() {
    await api(`/api/v1/projects/${project.id}/activity/read`, z.object({ lastReadAt: z.string() }), { method: "POST", json: {} });
    await qc.invalidateQueries({ queryKey: ["activity", project.id] });
  }
  if (data.isPending) return <p role="status" className="dim">loading...</p>;
  if (data.isError) return <p role="alert" className="err">Could not load activity</p>;
  return (
    <div className="activity-page">
      <div className="activity-toolbar"><button onClick={() => void markRead()}>mark read</button><button onClick={() => qc.invalidateQueries({ queryKey: ["activity", project.id] })}>refresh</button></div>
      <div className="activity-list">
        {data.data.items.map((item) => (
          <div className={`activity-row${item.unread ? " unread" : ""}`} key={item.id}>
            <span className="dim">{item.source}</span>
            <span className="chip">{item.kind}</span>
            <span>{item.title}{item.detail && <span className="dim"> — {item.detail}</span>}</span>
          </div>
        ))}
      </div>
      {data.data.nextCursor && <button onClick={() => setCursor(data.data.nextCursor ?? undefined)}>more</button>}
    </div>
  );
}
