import { useMemo, useState } from "react";
import type { MergeResolutionValue, ProjectDto } from "@phrenia/shared";
import { ApiError } from "./api";
import { useHistory, useMergeBranch, useMergePreview, useTasks } from "./queries";

export default function MergePage({
  project,
  sourceId,
  targetId,
}: {
  project: ProjectDto;
  sourceId: string;
  targetId: string;
}) {
  const preview = useMergePreview(project.id, sourceId, targetId);
  const merge = useMergeBranch(project.id, sourceId);
  const tasks = useTasks(project.id);
  const targetHistory = useHistory(project.id, targetId);
  const sourceHistory = useHistory(project.id, sourceId);
  const [resolutions, setResolutions] = useState<Record<string, MergeResolutionValue>>({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const titleById = useMemo(
    () => new Map((tasks.data ?? []).map((task) => [task.id, task.title])),
    [tasks.data],
  );

  if (preview.isPending) return <p role="status" className="dim">loading the comparison...</p>;
  if (preview.isError) return <div className="warn" role="alert"><div className="err-title">cannot reach the server</div><div className="dim">check that the API is running, then try again.</div></div>;
  const data = preview.data;
  const conflictCount = data.conflicts.length;
  const unresolved = data.conflicts.filter((conflict) => {
    const key = conflict.kind === "field" ? `${conflict.taskId}:${conflict.field}` : conflict.taskId;
    return resolutions[key] === undefined;
  });

  async function runMerge() {
    setError(""); setDone("");
    try {
      await merge.mutateAsync({
        targetBranchId: targetId,
        baseCommitId: data.target.headCommitId,
        message: message.trim() || undefined,
        resolutions,
      });
      setDone("Merged. The source branch is now marked merged.");
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.detail ?? caught.title : "Could not merge");
    }
  }

  const automaticCount = data.incoming.filter((change) => change.status === "applied").length;

  return (
    <section className="merge-page">
      <div className="merge-layout">
        <div className="merge-main">
          <div className="merge-toolbar">
            <span className="dim">merge</span>
            <button type="button" onClick={() => { window.location.hash = `#/timeline`; }}>{data.source.name}</button>
            <span aria-hidden="true">→</span>
            <button type="button" onClick={() => { window.location.hash = `#/timeline`; }}>{data.target.name}</button>
          </div>
          <div className="merge-summary">
            <span className="ok">{automaticCount} combine automatically</span>
            <span className="dim"> · </span>
            <span className="bad">{conflictCount} need your decision</span>
          </div>

          {data.incoming.filter((change) => change.status === "applied").map((change) => (
            <article className="merge-change" key={`${change.taskId}:${change.field ?? change.kind}`}>
              <div className="merge-change-title">
                <span>{titleById.get(change.taskId) ?? change.taskId}</span>
                <span className="dim small"> · {change.kind}{change.field ? ` ${change.field}` : ""}</span>
              </div>
              <div className="box merge-result"><span className="ok">auto</span> &nbsp; applied from {data.source.name}</div>
            </article>
          ))}

          {data.conflicts.map((conflict) => {
            if (conflict.kind === "field") {
              const key = `${conflict.taskId}:${conflict.field}`;
              const title = titleById.get(conflict.taskId) ?? conflict.taskId;
              const other = resolutions[key];
              return (
                <article className="merge-change" key={key}>
                  <div className="merge-change-title"><span>{title}</span><span className="bad small"> · {conflict.field} conflict</span></div>
                  <div className="box conflict-options" role="radiogroup" aria-label={`${conflict.field} for ${title}`}>
                    {resolutions[key] === undefined && <span className="bad small">pick one</span>}
                    <label><input type="radio" name={key} checked={other === "ours"} onChange={() => setResolutions((v) => ({ ...v, [key]: "ours" }))} />{String(conflict.ours ?? "clear")} ({data.target.name})</label>
                    <label><input type="radio" name={key} checked={other === "theirs"} onChange={() => setResolutions((v) => ({ ...v, [key]: "theirs" }))} />{String(conflict.theirs ?? "clear")} ({data.source.name})</label>
                    <label>
                      <input type="radio" name={key} checked={typeof other === "object"} onChange={() => setResolutions((v) => ({ ...v, [key]: { custom: String(conflict.ours ?? "") } }))} />
                      other
                      {typeof other === "object" && (
                        <input
                          type="text"
                          aria-label={`Custom ${conflict.field} for ${title}`}
                          value={String(other.custom)}
                          onChange={(e) => setResolutions((v) => ({ ...v, [key]: { custom: e.target.value } }))}
                        />
                      )}
                    </label>
                  </div>
                </article>
              );
            }
            const title = titleById.get(conflict.taskId) ?? conflict.taskId;
            const choice = resolutions[conflict.taskId];
            return (
              <article className="merge-change" key={conflict.taskId}>
                <div className="merge-change-title"><span>{title}</span><span className="bad small"> · edited vs removed</span></div>
                <div className="box conflict-options" role="radiogroup" aria-label={`What to do with ${title}`}>
                  {resolutions[conflict.taskId] === undefined && <span className="bad small">pick one</span>}
                  <label><input type="radio" name={conflict.taskId} checked={choice === "keep"} onChange={() => setResolutions((v) => ({ ...v, [conflict.taskId]: "keep" }))} />keep edited task</label>
                  <label><input type="radio" name={conflict.taskId} checked={choice === "delete"} onChange={() => setResolutions((v) => ({ ...v, [conflict.taskId]: "delete" }))} />remove from plan</label>
                </div>
              </article>
            );
          })}

          {data.warnings.map((warning, index) => (
            <div className="box merge-warning" key={`${warning.kind}-${index}`}>
              <span className="bad">warning</span>
              <span> {warning.kind === "overlap" ? `${warning.taskIds.join(" and ")} overlap for ${warning.assigneeId}` : warning.kind}</span>
              <span className="dim"> Nothing is moved automatically.</span>
            </div>
          ))}

          <div className="box merge-submit">
            <label htmlFor="merge-message" className="lbl">merge message</label>
            <input id="merge-message" value={message} onChange={(e) => setMessage(e.target.value)} placeholder={`merge ${data.source.name} into ${data.target.name}`} />
            <div className="merge-actions">
              <button type="button" disabled={unresolved.length > 0 || merge.isPending || project.role === "viewer"} onClick={runMerge}>merge into {data.target.name}</button>
              {unresolved.length > 0 && <span className="bad small">resolve {unresolved.length} {unresolved.length === 1 ? "conflict" : "conflicts"} first</span>}
              <span style={{ flex: 1 }} />
              <button type="button" onClick={() => { window.location.hash = "#/timeline"; }}>cancel</button>
            </div>
            <div className="dim small merge-footnote">status, pomodoros and evidence are not changed by a merge</div>
            {error && <div className="err" role="alert">{error}</div>}
            {done && <div className="ok" role="status">{done}</div>}
          </div>
        </div>

        <aside className="merge-history">
          <div className="dim merge-history-title">history</div>
          <div className="history-list">
            {[...(sourceHistory.data ?? []), ...(targetHistory.data ?? [])]
              .filter((commit, index, rows) => rows.findIndex((x) => x.id === commit.id) === index)
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
              .map((commit) => (
                <div className="history-list-row" key={commit.id}>
                  <span className="history-node" aria-hidden="true" />
                  <span>{commit.message}<span className="dim small"><br />{commit.id.slice(-4)} · {commit.authorName}</span></span>
                </div>
              ))}
          </div>
        </aside>
      </div>
    </section>
  );
}
