import { useMemo, useState } from "react";
import {
  buildConflictExplanationRequest, buildDraftBranchRequest, buildEstimateRequest, buildPriorityRequest,
  ollamaProvider,
} from "@phrenia/ai-core";
import { type AiPrepareInput, type AiSuggestionDto as AiSuggestion } from "@phrenia/shared";
import {
  useAiPreferences, useAiSuggestions, useBranches, usePrepareAiSuggestion, useSaveAiOutput,
  useTasks, useDecideAiSuggestion,
} from "./queries";

export default function AiPlannerPage({ projectId }: { projectId: string }) {
  const preferences = useAiPreferences();
  const suggestions = useAiSuggestions(projectId);
  const tasks = useTasks(projectId);
  const branches = useBranches(projectId);
  const [taskId, setTaskId] = useState("");
  const [sourceBranchId, setSourceBranchId] = useState("");
  const [targetBranchId, setTargetBranchId] = useState("");
  const [message, setMessage] = useState("");
  const [active, setActive] = useState<AiSuggestion | null>(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const prepare = usePrepareAiSuggestion(projectId);
  const saveOutput = useSaveAiOutput(projectId);
  const decide = useDecideAiSuggestion(projectId, active?.id ?? "");
  const prefs = preferences.data;
  const taskList = tasks.data ?? [];
  const branchList = branches.data ?? [];
  const recent = suggestions.data ?? [];
  const busy = prepare.isPending || saveOutput.isPending || decide.isPending;
  const defaultBranchIds = useMemo(() => branchList.slice(0, 2).map((branch) => branch.id), [branchList]);
  const currentTask = taskList.find((task) => task.id === taskId) ?? taskList[0];

  const request = async (kind: AiPrepareInput["kind"]) => {
    setError("");
    setEditing(false);
    const selectedTaskId = taskId || currentTask?.id;
    if (!prefs?.permissions.enabled) {
      setError("AI suggestions are off. Turn them on in Settings before requesting one.");
      return;
    }
    if ((kind === "estimate" || kind === "prioritize") && !selectedTaskId) {
      setError("Choose a task first.");
      return;
    }
    try {
      const input: AiPrepareInput = {
        kind,
        ...((kind === "estimate" || kind === "prioritize") && selectedTaskId ? { taskId: selectedTaskId } : {}),
        ...(kind === "explain_conflict" ? {
          sourceBranchId: sourceBranchId || defaultBranchIds[0],
          targetBranchId: targetBranchId || defaultBranchIds[1] || defaultBranchIds[0],
        } : {}),
        ...(kind === "draft_branch" ? { message } : {}),
      };
      const result = await prepare.mutateAsync(input);
      if (!("system" in result)) {
        setActive(result);
        return;
      }

      const provider = ollamaProvider({ model: prefs.localModel });
      let output: unknown;
      const generationInput = { system: result.system, input: result.input };
      if (kind === "estimate") output = await provider.generate({ ...buildEstimateRequest(result.input), ...generationInput });
      else if (kind === "prioritize") output = await provider.generate({ ...buildPriorityRequest(result.input), ...generationInput });
      else if (kind === "explain_conflict") output = await provider.generate({ ...buildConflictExplanationRequest(result.input), ...generationInput });
      else output = await provider.generate({ ...buildDraftBranchRequest(result.input), ...generationInput });
      if (!output || typeof output !== "object" || Array.isArray(output)) {
        throw new Error("The AI provider returned an invalid response.");
      }
      const saved = await saveOutput.mutateAsync({
        suggestionId: result.suggestion.id, output: Object.fromEntries(Object.entries(output)),
      });
      setActive(saved);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The AI suggestion could not be generated.");
    }
  };

  const decideSuggestion = async (decision: "accepted" | "modified" | "rejected", output?: Record<string, unknown>) => {
    if (!active) return;
    setError("");
    try {
      const saved = await decide.mutateAsync({ decision, ...(output ? { output } : {}) });
      setActive(saved);
      if (decision === "modified") {
        setEditing(false);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The decision could not be saved.");
    }
  };

  const selected = active ?? recent[0] ?? null;

  return (
    <div className="ai-planner">
      <section>
        <div className="ai-planner-toolbar"><span className="dim">planner</span><span className="toolbar-space" />
          <button type="button" onClick={() => { setActive(null); setMessage(""); setEditing(false); }}>new chat</button>
        </div>
        {!prefs?.permissions.enabled && (
          <div className="viewer-note" role="status">AI is off. Turn on suggestions in <a href="#/settings">Settings</a>; nothing is sent while it is off.</div>
        )}
        {selected?.chatText && <div className="ai-chat-prompt"><span className="dim">you</span><p>{selected.chatText}</p></div>}
        {selected ? (
          <section className="ai-suggestion" aria-label={`${selected.kind.replace("_", " ")} suggestion`}>
            <div className="dim">phrenia AI</div>
            <SuggestionCard suggestion={selected} />
            {selected.output && selected.decision !== "accepted" && selected.decision !== "rejected" && selected.decision !== "failed" && (
              <div className="button-row ai-actions">
                <button type="button" onClick={() => decideSuggestion("accepted")} disabled={busy}>accept</button>
                <button type="button" onClick={() => setEditing((value) => !value)} disabled={busy}>modify</button>
                <button type="button" onClick={() => decideSuggestion("rejected")} disabled={busy}>reject</button>
              </div>
            )}
            {selected.decision === "accepted" && <p className="ok">accepted{selected.resultBranchId ? " · draft branch created" : ""}</p>}
            {selected.decision === "modified" && <p className="dim">modified · accept to apply</p>}
            {selected.decision === "rejected" && <p className="dim">rejected</p>}
            {selected.decision === "failed" && <p className="err">provider unavailable</p>}
            {editing && <StructuredSuggestionEditor
              key={`${selected.id}-${selected.decision}`}
              suggestion={selected}
              disabled={busy}
              onSave={(output) => decideSuggestion("modified", output)}
            />}
          </section>
        ) : <p className="dim">ask for a plan, an estimate, or an explanation. nothing changes until you accept a suggestion.</p>}

        <div className="ai-prompt">
          <label className="sr-only" htmlFor="ai-message">Message the planner</label>
          <textarea id="ai-message" value={message} onChange={(event) => setMessage(event.target.value)}
            placeholder="ask for a plan, an estimate, or an explanation..." rows={3} />
          <div className="ai-prompt-controls">
            <label className="field"><span className="lbl">task for estimate or priority</span>
              <select value={taskId || currentTask?.id || ""} onChange={(event) => setTaskId(event.target.value)}>
                <option value="">choose a task</option>
                {taskList.map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}
              </select>
            </label>
            <div className="button-row">
              <button type="button" onClick={() => request("estimate")} disabled={busy || !prefs?.permissions.enabled || !currentTask}>estimate a task</button>
              <button type="button" onClick={() => request("prioritize")} disabled={busy || !prefs?.permissions.enabled || !currentTask}>what should i do first</button>
              <button type="button" onClick={() => request("explain_conflict")} disabled={busy || !prefs?.permissions.enabled}>explain a conflict</button>
              <button type="button" onClick={() => request("draft_branch")} disabled={busy || !prefs?.permissions.enabled}>send · draft a branch</button>
            </div>
          </div>
          <div className="ai-conflict-selectors">
            <label className="field"><span className="lbl">conflict source</span>
              <select value={sourceBranchId || defaultBranchIds[0] || ""} onChange={(event) => setSourceBranchId(event.target.value)}>
                {branchList.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
              </select>
            </label>
            <label className="field"><span className="lbl">compare with</span>
              <select value={targetBranchId || defaultBranchIds[1] || defaultBranchIds[0] || ""} onChange={(event) => setTargetBranchId(event.target.value)}>
                {branchList.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
              </select>
            </label>
          </div>
        </div>
        {(error || prepare.isError || saveOutput.isError || decide.isError) && <p role="alert" className="err">{error || "The request failed. Your plan has not been changed."}</p>}
      </section>

      <aside className="ai-side">
        <div className="h first">what it can see</div>
        {prefs ? (
          <>
            <ul className="ai-permissions">
              <li>task titles and notes: {prefs.permissions.taskText ? "on" : "off"}</li>
              <li>deadlines and estimates: {prefs.permissions.deadlinesAndEstimates ? "on" : "off"}</li>
              <li>subtasks and progress: {prefs.permissions.subtasksAndProgress ? "on" : "off"}</li>
              <li>your Pomodoro history: {prefs.permissions.pomodoroHistory ? "on" : "off"}</li>
              <li>Canvas grades: {prefs.permissions.canvasGrades ? "on" : "off"}</li>
              <li>calendar busy times: {prefs.permissions.calendarBusy ? "on" : "off"}</li>
            </ul>
            <p className="dim small">Google Docs text and source code are never sent.</p>
            <p className="dim small">provider: {prefs.provider === "gemini" ? "Google Gemini free tier; Google may use data sent to improve its products." : "Ollama on this computer; your data stays local."}</p>
            <p className="dim small">{Math.max(0, prefs.dailyLimit - prefs.usedToday)} of {prefs.dailyLimit} suggestions left today. <a href="#/settings">settings</a></p>
          </>
        ) : <p role="status" className="dim">loading preferences...</p>}
        <div className="h">suggestion log</div>
        {recent.length ? recent.map((item) => (
          <button className="ai-log-entry" key={item.id} type="button" onClick={() => { setActive(item); setEditing(false); }}>
            {new Date(item.createdAt).toLocaleDateString()} · {item.kind.replace("_", " ")} · {item.decision}
          </button>
        )) : <p className="dim small">no suggestions yet</p>}
      </aside>
    </div>
  );
}

function StructuredSuggestionEditor({ suggestion, disabled, onSave }: {
  suggestion: AiSuggestion; disabled: boolean; onSave: (output: Record<string, unknown>) => void;
}) {
  const [validationError, setValidationError] = useState("");
  const output = suggestion.output ?? {};
  const save = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "").trim();
    const lines = (name: string) => text(name).split("\n").map((line) => line.trim()).filter(Boolean);
    let changes: Record<string, unknown> = {};
    if (suggestion.kind === "estimate") {
      const minutesLow = Number(text("minutesLow"));
      const minutesHigh = Number(text("minutesHigh"));
      if (!Number.isInteger(minutesLow) || !Number.isInteger(minutesHigh) || minutesLow < 0 || minutesHigh < minutesLow) {
        setValidationError("Enter a nonnegative minimum that is no greater than the maximum.");
        return;
      }
      changes = { minutesLow, minutesHigh, confidence: text("confidence"), assumptions: lines("assumptions") };
    } else if (suggestion.kind === "prioritize") {
      changes = { priority: text("priority"), reason: text("reason") };
    } else if (suggestion.kind === "explain_conflict") {
      changes = { explanation: text("explanation"), considerations: lines("considerations") };
    } else {
      changes = { name: text("name"), description: text("description"), message: text("message") };
    }
    setValidationError("");
    onSave({ ...output, ...changes });
  };
  return (
    <form className="ai-structured-editor" onSubmit={save}>
      {validationError && <p role="alert" className="err">{validationError}</p>}
      {suggestion.kind === "estimate" ? (
        <>
          <label className="field"><span>minimum minutes</span><input name="minutesLow" type="number" min="0" step="1" defaultValue={String(output.minutesLow ?? 0)} required /></label>
          <label className="field"><span>maximum minutes</span><input name="minutesHigh" type="number" min="0" step="1" defaultValue={String(output.minutesHigh ?? 0)} required /></label>
          <label className="field"><span>confidence</span><select name="confidence" defaultValue={String(output.confidence ?? "low")}><option value="low">low</option><option value="medium">medium</option><option value="high">high</option></select></label>
          <label className="field"><span>assumptions · one per line</span><textarea name="assumptions" rows={3} defaultValue={Array.isArray(output.assumptions) ? output.assumptions.join("\n") : ""} /></label>
          <p className="dim small">Suggested steps are unchanged.</p>
        </>
      ) : suggestion.kind === "prioritize" ? (
        <>
          <label className="field"><span>priority</span><select name="priority" defaultValue={String(output.priority ?? "p2")}><option>p1</option><option>p2</option><option>p3</option></select></label>
          <label className="field"><span>reason</span><textarea name="reason" rows={3} defaultValue={String(output.reason ?? "")} required /></label>
        </>
      ) : suggestion.kind === "explain_conflict" ? (
        <>
          <label className="field"><span>explanation</span><textarea name="explanation" rows={4} defaultValue={String(output.explanation ?? "")} required /></label>
          <label className="field"><span>considerations · one per line</span><textarea name="considerations" rows={3} defaultValue={Array.isArray(output.considerations) ? output.considerations.join("\n") : ""} /></label>
        </>
      ) : (
        <>
          <label className="field"><span>branch name</span><input name="name" defaultValue={String(output.name ?? "")} maxLength={60} required /></label>
          <label className="field"><span>description</span><textarea name="description" rows={2} defaultValue={String(output.description ?? "")} /></label>
          <label className="field"><span>commit message</span><input name="message" defaultValue={String(output.message ?? "")} maxLength={200} /></label>
          <p className="dim small">Proposed task changes remain as drafted.</p>
        </>
      )}
      <button type="submit" disabled={disabled}>save modification</button>
    </form>
  );
}

function SuggestionCard({ suggestion }: { suggestion: AiSuggestion }) {
  const output = suggestion.output;
  if (!output) return <div className="box ai-card"><p className="dim">waiting for the local model...</p></div>;
  if (suggestion.kind === "estimate") {
    const steps = Array.isArray(output.steps) ? output.steps as { title: string; minutes: number }[] : [];
    return <div className="box ai-card">
      <strong>{String(output.minutesLow ?? "?")}–{String(output.minutesHigh ?? "?")} minutes of focus</strong>
      <ul>{steps.map((step, index) => <li key={`${step.title}-${index}`}>{step.title} · {step.minutes} min</li>)}</ul>
      <p className="dim small">confidence: {String(output.confidence)} · {output.usedHistory ? "uses your Pomodoro history" : "no personal history used"}</p>
      {Array.isArray(output.assumptions) && <p className="dim small">assumptions: {output.assumptions.join("; ")}</p>}
    </div>;
  }
  if (suggestion.kind === "prioritize") return <div className="box ai-card"><strong>suggested {String(output.priority)}</strong><p>{String(output.reason)}</p><p className="dim small">not applied yet</p></div>;
  if (suggestion.kind === "explain_conflict") return <div className="box ai-card"><p>{String(output.explanation)}</p>{Array.isArray(output.considerations) && <ul>{output.considerations.map((item, index) => <li key={index}>{String(item)}</li>)}</ul>}</div>;
  const changes = Array.isArray(output.changes) ? output.changes as unknown[] : [];
  return <div className="box ai-card ai-draft">
    <strong>draft branch · {String(output.name)}</strong><span className="chip">draft, not saved</span>
    <p>{String(output.description || "nothing has changed yet.")}</p>
    <p>{changes.length} proposed plan changes</p>
    <ul>{changes.map((change, index) => <li key={index}>{JSON.stringify(change)}</li>)}</ul>
    <p className="dim small">Nothing is saved until you accept. Main remains unchanged until then.</p>
  </div>;
}
