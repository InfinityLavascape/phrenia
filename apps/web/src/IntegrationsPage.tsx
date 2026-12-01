import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CanvasCourseDto, CanvasSettingsInput, IntegrationConnectionDto, type ProjectDto,
} from "@phrenia/shared";
import { z } from "zod";
import { api, ApiError } from "./api";

const connectionList = z.array(IntegrationConnectionDto);
const authorizationUrl = z.object({ authorizationUrl: z.string().url() });
const settingsResult = z.object({ settings: CanvasSettingsInput, version: z.number().int() });
type CanvasSettings = z.infer<typeof CanvasSettingsInput>;
const emptySettings: CanvasSettings = { selectedCourseIds: [], deadlineRule: "ask" };

export default function IntegrationsPage({ project }: { project: ProjectDto }) {
  const queryClient = useQueryClient();
  const [message, setMessage] = useState(() => {
    const code = new URLSearchParams(window.location.search).get("integrationError");
    return code ? `Canvas connection failed (${code.replaceAll("_", " ")}). Try again.` : "";
  });
  const connections = useQuery({
    queryKey: ["integrations", project.id],
    queryFn: () => api(`/api/v1/projects/${project.id}/integrations`, connectionList),
  });
  const canvas = connections.data?.find((item) => item.provider === "canvas");
  const connected = canvas?.status === "connected";
  const canvasStatusLabel = canvas?.status === "connected" ? "connected"
    : canvas?.status === "needs_reauthorization" ? "needs reauthorization"
      : canvas?.status === "error" ? "error"
        : "disconnected";
  const canvasStatusClass = canvas?.status === "connected" ? "ok"
    : canvas?.status === "needs_reauthorization" || canvas?.status === "error" ? "warn-text"
      : "dim";
  const courses = useQuery({
    queryKey: ["integrations", project.id, "canvas-courses"],
    enabled: !!connected,
    queryFn: () => api(`/api/v1/projects/${project.id}/integrations/canvas/courses`, z.array(CanvasCourseDto)),
  });
  const parsedSettings = useMemo(
    () => CanvasSettingsInput.safeParse(canvas?.settings ?? emptySettings),
    [canvas?.settings],
  );
  const selectedIds = parsedSettings.success ? parsedSettings.data.selectedCourseIds : [];
  const deadlineRule = parsedSettings.success ? parsedSettings.data.deadlineRule : "ask";

  const connect = useMutation({
    mutationFn: () => api(`/api/v1/projects/${project.id}/integrations/canvas/connect`, authorizationUrl, { method: "POST" }),
    onSuccess: ({ authorizationUrl: url }) => window.location.assign(url),
    onError: (error) => setMessage(error instanceof Error ? error.message : "Could not connect Canvas"),
  });
  const saveSettings = useMutation({
    mutationFn: (next: CanvasSettings) => {
      if (canvas?.version == null) throw new Error("Reload Canvas settings before saving");
      return api(`/api/v1/projects/${project.id}/integrations/canvas/settings`, settingsResult, {
        method: "PUT", json: next, ifMatch: canvas.version,
      });
    },
    onSuccess: async () => {
      setMessage("Canvas settings saved");
      await queryClient.invalidateQueries({ queryKey: ["integrations", project.id] });
    },
    onError: (error) => setMessage(error instanceof ApiError && error.status === 412
      ? "Canvas settings changed elsewhere. Reload and try again."
      : error instanceof Error ? error.message : "Could not save Canvas settings"),
  });
  const disconnect = useMutation({
    mutationFn: () => {
      if (canvas?.version == null) throw new Error("Reload Canvas settings before disconnecting");
      return api(`/api/v1/projects/${project.id}/integrations/canvas`, z.void(), {
        method: "DELETE", ifMatch: canvas.version,
      });
    },
    onSuccess: async () => {
      setMessage("Canvas disconnected. The saved token was removed.");
      await queryClient.invalidateQueries({ queryKey: ["integrations", project.id] });
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : "Could not disconnect Canvas"),
  });

  function saveCourseSelection(courseId: number, selected: boolean) {
    const ids = new Set(selectedIds);
    if (selected) ids.add(courseId);
    else ids.delete(courseId);
    saveSettings.mutate({ selectedCourseIds: [...ids], deadlineRule });
  }

  function saveDeadlineRule(rule: CanvasSettings["deadlineRule"]) {
    saveSettings.mutate({ selectedCourseIds: selectedIds, deadlineRule: rule });
  }

  if (connections.isPending) return <p role="status" className="dim">loading integrations...</p>;
  if (connections.isError) return <p role="alert" className="err">Could not load integrations: {connections.error.message}</p>;

  return (
    <div className="integrations-layout">
      <section aria-labelledby="connections-heading">
        <h2 id="connections-heading" className="dim integrations-section-title">connections</h2>
        {message && <p role="status" className="small">{message}</p>}
        {!parsedSettings.success && connected && <p role="alert" className="err">Canvas settings are invalid. Disconnect and reconnect to reset them.</p>}

        <article className="box integration-card" aria-labelledby="canvas-heading">
          <div className="integration-header">
            <h3 id="canvas-heading">canvas</h3>
            <span className={canvasStatusClass}>{canvasStatusLabel}</span>
            {canvas?.lastSyncAt && <span className="dim small">last sync {new Date(canvas.lastSyncAt).toLocaleString()}</span>}
            <span className="integration-spacer" />
            {canvas?.configured ? (
              connected || canvas?.status === "needs_reauthorization" ? (
                <>
                  <button type="button" disabled={connect.isPending || disconnect.isPending} onClick={() => connect.mutate()}>
                    reconnect
                  </button>
                  <button type="button" disabled={disconnect.isPending || canvas?.version == null} onClick={() => disconnect.mutate()}>
                    disconnect
                  </button>
                </>
              ) : (
                <button type="button" disabled={connect.isPending} onClick={() => connect.mutate()}>
                  connect
                </button>
              )
            ) : <span className="dim small">not configured</span>}
          </div>
          {canvas?.lastError && <p role="alert" className="err small">{canvas.lastError}</p>}
          {!canvas?.configured && (
            <p className="dim small">Canvas OAuth is not set up on this server. Ask the administrator to configure the approved instance.</p>
          )}
          {connected && (
            <div className="integration-body">
              <div className="integration-label">courses to sync</div>
              {courses.isPending && <p role="status" className="dim">loading courses...</p>}
              {courses.isError && <p role="alert" className="err">{courses.error.message}</p>}
              {courses.data?.map((course) => (
                <label key={course.id} className="integration-row">
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(course.id)}
                    disabled={saveSettings.isPending || !parsedSettings.success}
                    onChange={(event) => saveCourseSelection(course.id, event.target.checked)}
                  />
                  <span className="integration-row-title">{course.name}</span>
                  <span className="dim">{course.workflowState ?? ""}</span>
                </label>
              ))}
              {courses.data?.length === 0 && <p className="dim">No active Canvas courses were found.</p>}
              <div className="integration-label">when canvas changes a deadline you edited</div>
              <div className="integration-choice-group" role="group" aria-label="Deadline change rule">
                {([
                  ["ask", "ask me"],
                  ["keep_mine", "keep mine"],
                  ["use_canvas", "use canvas"],
                ] as const).map(([rule, label]) => (
                  <button key={rule} type="button" aria-pressed={deadlineRule === rule}
                    disabled={saveSettings.isPending || !parsedSettings.success}
                    onClick={() => saveDeadlineRule(rule)}>{label}</button>
                ))}
              </div>
              <p className="dim small">Imports courses, assignments and quizzes only. Never edits Canvas or reads submissions. Grades and weights stay off until you allow them for AI.</p>
            </div>
          )}
        </article>

        <ProviderCard name="google-docs" label="google docs" />
        <ProviderCard name="wakatime" label="wakatime" />
        <article className="box integration-card">
          <div className="integration-header">
            <h3>google calendar</h3><span className="dim">off</span><span className="dim small">optional</span><span className="integration-spacer" />
            <button type="button" disabled>connect</button>
          </div>
          <div className="integration-body dim small">Read-only. Only busy and free times, used to warn about clashes. Event titles are never imported.</div>
        </article>
      </section>

      <aside aria-labelledby="evidence-heading">
        <div className="integration-evidence-heading">
          <h2 id="evidence-heading" className="dim">evidence from connections</h2>
          <span className="dim small">all · docs · wakatime</span>
        </div>
        <p className="dim small">No connection evidence yet. Activity is shown here after a provider sync.</p>
        <p className="dim small integration-disclaimer">Evidence from connections is labeled by source and can be undone. No activity does not mean no progress.</p>
      </aside>
    </div>
  );
}

function ProviderCard({ name, label }: { name: "google-docs" | "wakatime"; label: string }) {
  return (
    <article className="box integration-card">
      <div className="integration-header">
        <h3>{label}</h3><span className="dim">disconnected</span><span className="integration-spacer" />
        <button type="button" disabled>connect</button>
      </div>
      <div className="integration-body dim small">
        {name === "google-docs"
          ? "Reads the title, link and last edited time of documents you choose. Never reads document text."
          : "Reads daily coding time summaries only. No raw file-level heartbeats."}
        <p className="integration-setup-note">Provider setup is not configured on this server yet.</p>
      </div>
    </article>
  );
}
