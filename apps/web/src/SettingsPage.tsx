import { useEffect, useState } from "react";
import type { MeDto, ProjectDto } from "@phrenia/shared";
import {
  DEFAULT_OLLAMA_URL, LOCAL_MODEL_PRESETS, WINDOWS_ORIGINS_COMMAND,
  deleteModel, detectOllama, pullModel, type OllamaStatus, type PullProgress,
} from "@phrenia/ai-core";
import type { AiPreferencesDto, UpdateAiPreferences } from "@phrenia/shared";
import { ProjectRows, QuickAddProject } from "./ProjectForms";
import { useAiPreferences, useConfig, useUpdateAiPreferences } from "./queries";

const SECTIONS = [
  { id: "account", label: "account" },
  { id: "projects", label: "projects" },
  { id: "this-project", label: "this project" },
] as const;

export default function SettingsPage({ me, projects, current, onPick, onSignOut }: {
  me: MeDto; projects: ProjectDto[]; current: ProjectDto; onPick: (id: string) => void; onSignOut: () => void;
}) {
  const preferences = useAiPreferences();
  const config = useConfig();
  const updateAi = useUpdateAiPreferences();
  const prefs = preferences.data;
  const saveAi = (patch: UpdateAiPreferences["permissions"], provider = prefs?.provider, localModel = prefs?.localModel, keepChatText = prefs?.keepChatText) => {
    if (!prefs || !provider || !localModel || keepChatText === undefined) return;
    updateAi.mutate({
      version: prefs.version,
      patch: { permissions: patch, provider, localModel, keepChatText },
    });
  };
  const updatePrefs = (patch: Partial<Pick<AiPreferencesDto, "provider" | "localModel" | "keepChatText">>) => {
    if (!prefs) return;
    updateAi.mutate({
      version: prefs.version,
      patch: {
        permissions: prefs.permissions, provider: patch.provider ?? prefs.provider,
        localModel: patch.localModel ?? prefs.localModel, keepChatText: patch.keepChatText ?? prefs.keepChatText,
      },
    });
  };
  const jump = (id: string) => (e: React.MouseEvent) => {
    e.preventDefault(); // the address bar's # is used for tabs, so jump without changing it
    document.getElementById(id)?.scrollIntoView({ block: "start" });
  };

  return (
    <div className="settings">
      <nav className="index" aria-label="Settings sections">
        {[...SECTIONS, { id: "data-privacy", label: "data and privacy" }].map((s) => <a key={s.id} href="#/settings" onClick={jump(s.id)}>{s.label}</a>)}
      </nav>
      <div>
        <h2 className="h" id="account" style={{ fontSize: 13, fontWeight: 400 }}>account</h2>
        <div className="box">
          <div className="sr"><div>name<div className="d">shown to teammates</div></div><span>{me.user.name}</span></div>
          <div className="sr"><div>email<div className="d">used to sign in</div></div><span>{me.user.email}</span></div>
          <div className="sr"><div>sign out<div className="d">ends this session on this device.</div></div><button type="button" onClick={onSignOut}>sign out</button></div>
        </div>

        <h2 className="h" id="projects" style={{ fontSize: 13, fontWeight: 400 }}>projects</h2>
        <div className="box">
          {projects.map((p) => (
            <div className="sr" key={p.id}>
              <div>{p.name}<div className="d">{p.role}{p.id === current.id ? " · open now" : ""}</div></div>
              {p.id === current.id
                ? <span className="dim small">current</span>
                : <button type="button" onClick={() => onPick(p.id)} aria-label={`Open ${p.name}`}>open</button>}
            </div>
          ))}
          <div className="sr block">
            <QuickAddProject id="new-project" label="new project" placeholder="type a project name and hit enter..." hint={'e.g. "term project" · up to 80 characters'} onCreated={(p) => onPick(p.id)} />
          </div>
        </div>

        <h2 className="h" id="this-project" style={{ fontSize: 13, fontWeight: 400 }}>this project · {current.name}</h2>
        <ProjectRows project={current} />

        <h2 className="h" id="data-privacy">data and privacy</h2>
        <p className="dim small">you decide what leaves phrenia. nothing below is on unless you turn it on.</p>
        {preferences.isPending ? <p role="status" className="dim">loading AI preferences...</p> : preferences.isError ? (
          <p role="alert" className="err">Could not load AI preferences.</p>
        ) : prefs ? (
          <>
            <div className="box">
              <label className="sr">
                <span>turn on AI suggestions<div className="d">off by default. nothing is sent to an AI service while this is off.</div></span>
                <input type="checkbox" checked={prefs.permissions.enabled} disabled={updateAi.isPending}
                  onChange={(event) => saveAi({ ...prefs.permissions, enabled: event.target.checked })} />
              </label>
              <div className="sr">
                <div>who processes your data<div className="d">
                  {prefs.provider === "gemini"
                    ? "Google Gemini free tier. Google may use what is sent to improve its products. Only permitted fields are sent."
                    : "Ollama runs on this computer. Your task data stays in your browser and does not leave your device."}
                </div></div>
                <select aria-label="AI provider" value={prefs.provider} disabled={updateAi.isPending}
                  onChange={(event) => updatePrefs({ provider: event.target.value as AiPreferencesDto["provider"] })}>
                  <option value="local-ollama">Ollama on this computer</option>
                  {config.data?.geminiEnabled && <option value="gemini">Google Gemini free tier</option>}
                </select>
              </div>
              {prefs.provider === "local-ollama" && (
                <OllamaModelSetup enabled={prefs.permissions.enabled} model={prefs.localModel} saving={updateAi.isPending}
                  onSelectModel={(localModel) => updatePrefs({ localModel })} />
              )}
              <div className="sr"><div>daily limit<div className="d">when the limit is used up, suggestions pause and the rest of Phrenia keeps working.</div></div>
                <span className="small">{Math.max(0, prefs.dailyLimit - prefs.usedToday)} of {prefs.dailyLimit} left today</span></div>
            </div>

            <h3 className="h small">what AI can see once it is on</h3>
            <div className="box">
              {([
                ["taskText", "task titles and notes"],
                ["deadlinesAndEstimates", "deadlines and estimates"],
                ["subtasksAndProgress", "subtasks and progress"],
                ["pomodoroHistory", "pomodoro history · yours only"],
                ["canvasGrades", "Canvas grades and weights"],
                ["calendarBusy", "calendar busy times"],
              ] as const).map(([key, label]) => (
                <label className="sr" key={key}>
                  <span>{label}{key === "pomodoroHistory" && <span className="d">helps estimates fit you; never used for another person's suggestions.</span>}</span>
                  <input type="checkbox" checked={prefs.permissions[key]} disabled={!prefs.permissions.enabled || updateAi.isPending}
                    onChange={(event) => saveAi({ ...prefs.permissions, [key]: event.target.checked })} />
                </label>
              ))}
              <div className="sr"><div>Google Docs text<div className="d">never read automatically. Source code is never sent.</div></div><span className="dim small">never by default</span></div>
            </div>

            <h3 className="h small">what is kept</h3>
            <div className="box">
              <label className="sr"><span>keep the full text of AI chats<div className="d">off: only the suggestion type, time, requester and decision are kept.</div></span>
                <input type="checkbox" checked={prefs.keepChatText} disabled={updateAi.isPending}
                  onChange={(event) => updatePrefs({ keepChatText: event.target.checked })} /></label>
              <p className="dim small">Phrenia does not train models on your data. AI suggestions never change a plan until you accept them.</p>
            </div>
            {updateAi.isError && <p role="alert" className="err">AI settings changed elsewhere or could not be saved. Reload this page and try again.</p>}
          </>
        ) : null}
      </div>
    </div>
  );
}

function OllamaModelSetup({ enabled, model, saving, onSelectModel }: {
  enabled: boolean; model: string; saving: boolean; onSelectModel: (tag: string) => void;
}) {
  const [status, setStatus] = useState<OllamaStatus | null>(null);
  const [tag, setTag] = useState(model);
  const [progress, setProgress] = useState<PullProgress | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { setTag(model); }, [model]);

  const refresh = async () => {
    setError("");
    const result = await detectOllama();
    setStatus(result);
    if (!result.running) setError(result.hint ?? "Could not connect to Ollama.");
    return result;
  };
  useEffect(() => { if (enabled) void refresh(); }, [enabled]);

  const download = async () => {
    const value = tag.trim();
    if (!value) return;
    setBusy(true);
    setError("");
    setProgress(null);
    try {
      await pullModel(value, setProgress);
      onSelectModel(value);
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not download the model.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (value: string) => {
    setBusy(true);
    setError("");
    try {
      await deleteModel(value);
      await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not remove the model.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ollama-setup">
      <div className="sr ollama-model-picker">
        <label htmlFor="ai-model">local model<div className="d">Ollama runs on this computer. Choose or download a model to use it.</div></label>
        <span>
          <select id="ai-model" value={tag} disabled={saving || busy} onChange={(event) => {
            setTag(event.target.value);
            onSelectModel(event.target.value);
          }}>
            {!LOCAL_MODEL_PRESETS.some((preset) => preset.tag === tag) && <option value={tag}>{tag} · custom</option>}
            {LOCAL_MODEL_PRESETS.map((preset) => (
              <option key={preset.tag} value={preset.tag}>{preset.label} · {preset.tag}</option>
            ))}
          </select>
        </span>
      </div>
      <form className="local-model-form" onSubmit={(event) => {
        event.preventDefault();
        const value = tag.trim();
        if (value) onSelectModel(value);
      }}>
        <label className="sr-only" htmlFor="custom-local-model">Custom local model tag</label>
        <input id="custom-local-model" value={tag} disabled={saving || busy} onChange={(event) => setTag(event.target.value)} />
        <button type="submit" disabled={saving || busy || !tag.trim()}>use model tag</button>
      </form>
      <div className="ollama-model-actions">
        <button type="button" disabled={busy} onClick={() => { void refresh(); }}>check Ollama</button>
        <button type="button" disabled={busy || saving || !status?.running} onClick={() => { void download(); }}>
          {busy ? "working..." : `download ${tag}`}
        </button>
        <span role="status" aria-live="polite">
          {status?.running ? `Ollama running · ${status.models.length} model${status.models.length === 1 ? "" : "s"} installed` : "Ollama not connected"}
        </span>
      </div>
      {progress && <p className="small" role="status" aria-live="polite">
        {progress.status}{progress.completed !== undefined && progress.total
          ? ` · ${Math.floor(progress.completed / progress.total * 100)}%` : ""}
      </p>}
      {status?.running && status.models.length > 0 && (
        <ul className="ollama-model-list" aria-label="Installed Ollama models">
          {status.models.map((installed) => (
            <li key={installed.name}>
              <span>{installed.name}{installed.name === model ? " · in use" : ""}</span>
              <span className="button-row">
                {installed.name !== model && <button type="button" disabled={busy || saving} onClick={() => {
                  setTag(installed.name);
                  onSelectModel(installed.name);
                }}>use model</button>}
                <button type="button" disabled={busy || saving || installed.name === model}
                  aria-label={`Remove ${installed.name}`} onClick={() => { void remove(installed.name); }}>remove</button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {!status?.running && (
        <div className="ollama-help">
          <p>Start Ollama, then allow this site to connect. Run this once in PowerShell and restart Ollama:</p>
          <code>{WINDOWS_ORIGINS_COMMAND(window.location.origin)}</code>
          <p className="small dim">Ollama API: {DEFAULT_OLLAMA_URL}. Downloaded models stay on this computer.</p>
        </div>
      )}
      {error && <p role="alert" className="err">{error}</p>}
    </div>
  );
}
