import { useState, type FormEvent } from "react";
import { CreateProject, type ProjectDto } from "@phrenia/shared";
import { ApiError } from "./api";
import { useCreateProject, useUpdateProject } from "./queries";

/** One line, like the quick-add in the mockup: type a name and press Enter. */
export function QuickAddProject({ id, label, placeholder, hint, onCreated }: {
  id: string; label: string; placeholder: string; hint: string; onCreated?: (p: ProjectDto) => void;
}) {
  const create = useCreateProject();
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(""); setDone("");
    const form = e.currentTarget;
    const parsed = CreateProject.safeParse({ name: String(new FormData(form).get("name") ?? "") });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Check the name");
    try {
      const p = await create.mutateAsync(parsed.data);
      form.reset();
      setDone(`Created "${p.name}"`);
      onCreated?.(p);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not create the project"); }
  }

  return (
    <form onSubmit={submit} noValidate className="quick">
      <label htmlFor={id} className="lbl block" style={{ marginBottom: 6 }}>{label}</label>
      <input id={id} name="name" maxLength={80} placeholder={placeholder} autoComplete="off" aria-describedby={`${id}-hint`} />
      <div id={`${id}-hint`} className="dim small" style={{ marginTop: 8 }}>{hint}</div>
      {error && <p role="alert" className="err">{error}</p>}
      <p role="status" className="ok">{done}</p>
    </form>
  );
}

/** Rename and archive, in the mockup's settings rows. */
export function ProjectRows({ project }: { project: ProjectDto }) {
  const update = useUpdateProject(project.id);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const canEdit = project.role === "owner" || project.role === "editor";
  const canArchive = project.role === "owner";

  async function run(patch: { name?: string; status?: "active" | "archived"; useSprints?: boolean; useStoryPoints?: boolean }, message: string) {
    setError(""); setDone("");
    try { await update.mutateAsync({ patch, version: project.version }); setDone(message); }
    catch (err) {
      if (err instanceof ApiError && err.status === 412) setError("Someone else changed this project first. The latest version is now shown. Check it and try again.");
      else setError(err instanceof Error ? err.message : "Could not save");
    }
  }

  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void run({ name: String(new FormData(e.currentTarget).get("name") ?? "") }, "Saved");
  }

  return (
    <>
      <div className="box">
        <div className="sr">
          <div><label htmlFor="project-name">project name</label>{!canEdit && <div className="d">Your role ({project.role}) can read this project but not change it.</div>}</div>
          {/* key resets the field to the saved value after a reload */}
          <form key={`${project.id}-${project.version}`} onSubmit={save} noValidate>
            <input id="project-name" name="name" defaultValue={project.name} maxLength={80} readOnly={!canEdit} />
            {canEdit && <button type="submit" disabled={update.isPending}>save</button>}
          </form>
        </div>
        <label className="sr">
          <span>use sprints<span className="d">optional. sprints are not branches.</span></span>
          <input type="checkbox" checked={project.useSprints} disabled={!canEdit || update.isPending}
            onChange={(event) => void run({ useSprints: event.target.checked }, "Saved")} />
        </label>
        <label className="sr">
          <span>use story points<span className="d">scale 1, 2, 3, 5, 8. stored apart from hour estimates.</span></span>
          <input type="checkbox" checked={project.useStoryPoints} disabled={!canEdit || update.isPending}
            onChange={(event) => void run({ useStoryPoints: event.target.checked }, "Saved")} />
        </label>
        {canArchive && (
          <div className="sr">
            <div>archive project<div className="d">archived projects keep every commit, status and piece of evidence.</div></div>
            <button type="button" onClick={() => run({ status: "archived" }, "Archived")}>archive</button>
          </div>
        )}
      </div>
      {error && <p role="alert" className="err">{error}</p>}
      <p role="status" className="ok">{done}</p>
    </>
  );
}
