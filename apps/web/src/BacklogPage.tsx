import { useState } from "react";
import type { BacklogTaskDto, ProjectDto } from "@phrenia/shared";
import {
  useBacklog, useChangeSprintScope, useCreateBacklogTask, useCreateStory, usePlanBacklogTask,
  useResolveCanvasReview,
} from "./queries";

export default function BacklogPage({ project }: { project: ProjectDto }) {
  const backlog = useBacklog(project.id);
  const createTask = useCreateBacklogTask(project.id);
  const resolveCanvasReview = useResolveCanvasReview(project.id);
  const planTask = usePlanBacklogTask(project.id);
  const createStory = useCreateStory(project.id);
  const [title, setTitle] = useState("");
  const [storyTitle, setStoryTitle] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sprintId, setSprintId] = useState("");
  const [sort, setSort] = useState<"deadline" | "priority">("deadline");
  const availableSprints = (backlog.data?.sprints ?? []).filter((sprint) => sprint.status !== "completed");
  const selectedSprint = availableSprints.find((sprint) => sprint.id === sprintId);
  const scope = useChangeSprintScope(project.id, selectedSprint?.id ?? "");
  const tasks = [...(backlog.data?.tasks ?? [])].sort((a, b) => {
    if (sort === "priority") return String(a.fields.priority ?? "p4").localeCompare(String(b.fields.priority ?? "p4"));
    return String(a.fields.deadline ?? "9999").localeCompare(String(b.fields.deadline ?? "9999"));
  });
  const selected = tasks.filter((task) => selectedIds.includes(task.task.id));
  const selectedInSprint = selected.filter((task) => task.activeSprintId === selectedSprint?.id);

  const addTask = async (event: React.FormEvent) => {
    event.preventDefault();
    const value = title.trim();
    if (!value) return;
    await createTask.mutateAsync({ title: value });
    setTitle("");
  };
  const planSelected = async () => {
    for (const task of selected) await planTask.mutateAsync(task.task.id);
    setSelectedIds([]);
  };
  const addSelectedToSprint = async () => {
    if (!selectedSprint || !selected.length) return;
    await scope.mutateAsync({
      version: selectedSprint.version,
      patch: { changes: selected.map((task) => ({ taskId: task.task.id, action: "add" })) },
    });
    setSelectedIds([]);
  };
  const removeSelectedFromSprint = async () => {
    if (!selectedSprint || !selectedInSprint.length) return;
    await scope.mutateAsync({
      version: selectedSprint.version,
      patch: { changes: selectedInSprint.map((task) => ({ taskId: task.task.id, action: "remove" })) },
    });
    setSelectedIds([]);
  };
  const addStory = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected.length || !storyTitle.trim()) return;
    await createStory.mutateAsync({ title: storyTitle.trim(), description: "", taskIds: selected.map((task) => task.task.id) });
    setStoryTitle("");
  };
  if (backlog.isPending) return <p role="status" className="dim">loading backlog...</p>;
  if (backlog.isError) return <p role="alert" className="err">Could not load backlog: {backlog.error.message}</p>;

  return (
    <div className="agile-layout">
      <section>
        <form className="agile-quick-add" onSubmit={addTask}>
          <label className="sr-only" htmlFor="backlog-task">Add a task</label>
          <input id="backlog-task" value={title} onChange={(event) => setTitle(event.target.value)}
            placeholder="type a task and hit enter... (Tab autocompletes @assignee)" />
          {createTask.isError && <p role="alert" className="err">{createTask.error.message}</p>}
        </form>
        <div className="agile-toolbar">
          <span className="dim">backlog ({tasks.length})</span><span className="toolbar-space" />
          <span className="dim">sort:</span>
          <button type="button" aria-pressed={sort === "deadline"} onClick={() => setSort("deadline")}>deadline</button>
          <button type="button" aria-pressed={sort === "priority"} onClick={() => setSort("priority")}>priority</button>
          <a className="button-link" href="#/planner">AI suggest</a>
        </div>
        <div className="backlog-table">
          {tasks.length ? <table aria-label="Backlog tasks">
            <thead><tr className="backlog-row backlog-heading">
              <th scope="col">select</th><th scope="col">task</th><th scope="col">pri</th>
              <th scope="col">pts</th><th scope="col">est</th><th scope="col">due</th><th scope="col">source</th>
            </tr></thead>
            {(["canvas", "manual"] as const).map((source) => {
              const rows = tasks.filter((task) => task.task.source === source);
              return rows.length ? <tbody key={source}>
                <tr className="backlog-source"><th scope="rowgroup" colSpan={7}>{source === "canvas" ? "from canvas" : "manual"}</th></tr>
                {rows.map((task) => <BacklogRow key={task.task.id} task={task} selected={selectedIds.includes(task.task.id)}
                  onSelect={(checked) => setSelectedIds((ids) => checked ? [...ids, task.task.id] : ids.filter((id) => id !== task.task.id))} />)}
              </tbody> : null;
            })}
          </table> : <p className="dim">nothing in the backlog.</p>}
        </div>
        <div className="button-row agile-bulk-actions">
          <label className="field"><span className="lbl">add selected to sprint</span>
            <select value={sprintId} onChange={(event) => setSprintId(event.target.value)}>
              <option value="">choose a sprint</option>
              {availableSprints.map((sprint) => <option key={sprint.id} value={sprint.id}>{sprint.name}</option>)}
            </select>
          </label>
          <button type="button" disabled={!selected.length || !selectedSprint || scope.isPending || !project.useSprints}
            onClick={addSelectedToSprint}>add to sprint</button>
          <button type="button" disabled={!selectedInSprint.length || scope.isPending || !project.useSprints}
            onClick={removeSelectedFromSprint}>remove selected from sprint</button>
          <button type="button" disabled={!selected.length || planTask.isPending} onClick={planSelected}>plan on timeline</button>
          {!project.useSprints && <span className="dim small">enable sprints in Settings to use sprint scope.</span>}
        </div>
        {(scope.isError || planTask.isError) && <p role="alert" className="err">{scope.error?.message ?? planTask.error?.message}</p>}

        <h2 className="h">canvas sync</h2>
        <div className="box agile-canvas-note">
          {backlog.data.canvasReviews.length ? (
            <ul>{backlog.data.canvasReviews.map((review) => {
              const changes: string[] = [];
              if (review.previousTitle !== review.incomingTitle) {
                changes.push(`Canvas changed title "${review.previousTitle}" → "${review.incomingTitle}"`);
              }
              if (review.previousDeadline !== review.incomingDeadline) {
                changes.push(`Canvas moved deadline ${formatDeadline(review.previousDeadline)} → ${formatDeadline(review.incomingDeadline)}`);
              }
              return <li key={review.objectId}>
                <span>{review.taskTitle}: {changes.join("; ")}. Your value remains {formatDeadline(review.currentDeadline)}.</span>
                {project.role !== "viewer" && <span className="button-row agile-canvas-actions">
                  <button type="button" disabled={resolveCanvasReview.isPending}
                    aria-label={`Keep mine for ${review.taskTitle}`}
                    onClick={() => resolveCanvasReview.mutate({
                      objectId: review.objectId, version: review.version, decision: "keep_mine",
                    })}>keep mine</button>
                  <button type="button" disabled={resolveCanvasReview.isPending}
                    aria-label={`Use Canvas for ${review.taskTitle}`}
                    onClick={() => resolveCanvasReview.mutate({
                      objectId: review.objectId, version: review.version, decision: "use_canvas",
                    })}>use canvas</button>
                </span>}
              </li>;
            })}</ul>
          ) : <span className="dim">no Canvas changes need review.</span>}
          {resolveCanvasReview.isError && <p role="alert" className="err">{resolveCanvasReview.error.message}</p>}
        </div>
      </section>

      <aside>
        <h2 className="h first">plan selected into</h2>
        <div className="box agile-plan-options">
          {availableSprints.map((sprint) => <label key={sprint.id} className="agile-radio">
            <input type="radio" name="sprint-target" checked={sprintId === sprint.id} onChange={() => setSprintId(sprint.id)} />
            <span>{sprint.name} <span className="dim">{new Date(sprint.startsAt).toLocaleDateString()} — {new Date(sprint.endsAt).toLocaleDateString()}</span></span>
          </label>)}
          <label className="agile-radio"><input type="radio" name="sprint-target" checked={!sprintId} onChange={() => setSprintId("")} />
            <span>no sprint, just the timeline</span></label>
          {selectedSprint && <p className="dim small">{selectedSprint.taskCount} tasks · {project.useStoryPoints ? `${selectedSprint.storyPoints} pts` : "points are off"}</p>}
        </div>
        <h2 className="h">story</h2>
        <div className="box agile-stories">
          {(backlog.data.stories ?? []).map((story) => <article key={story.id}>
            <div>“{story.title}”</div>
            {story.description && <p className="dim small">{story.description}</p>}
            <p className="dim small">{story.taskIds.length} tasks</p>
          </article>)}
          {!backlog.data.stories.length && <p className="dim small">no stories linked yet.</p>}
          <form className="agile-story-form" onSubmit={addStory}>
            <label className="sr-only" htmlFor="story-title">New story title</label>
            <input id="story-title" value={storyTitle} maxLength={120} onChange={(event) => setStoryTitle(event.target.value)}
              placeholder="as a student, i can..." />
            <button type="submit" disabled={!selected.length || !storyTitle.trim() || createStory.isPending}>link selected tasks</button>
            {createStory.isError && <p role="alert" className="err">{createStory.error.message}</p>}
          </form>
        </div>
        <p className="dim small">burndown and retrospectives live in the sprints tab.</p>
      </aside>
    </div>
  );
}

function formatDeadline(value: string | null): string {
  return value ? new Date(value).toLocaleDateString() : "no deadline";
}

function BacklogRow({ task, selected, onSelect }: {
  task: BacklogTaskDto; selected: boolean; onSelect: (checked: boolean) => void;
}) {
  return <tr className="backlog-row">
    <td><input type="checkbox" aria-label={`select ${task.task.title}`} checked={selected} onChange={(event) => onSelect(event.target.checked)} /></td>
    <th scope="row"><a href={`#/task/${task.task.id}`}>{task.task.title}</a></th>
    <td className="right">{String(task.fields.priority ?? "-")}</td>
    <td className="right">{String(task.fields.storyPoints ?? "-")}</td>
    <td className="right">{typeof task.fields.plannedMinutes === "number" ? `${Math.floor(task.fields.plannedMinutes / 60)}h` : "-"}</td>
    <td className="right">{typeof task.fields.deadline === "string" ? task.fields.deadline.slice(0, 10) : "none"}</td>
    <td className="right dim">{task.task.source === "canvas" ? "canvas" : "you"}</td>
  </tr>;
}
