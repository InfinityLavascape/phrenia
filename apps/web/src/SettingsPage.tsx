import type { MeDto, ProjectDto } from "@phrenia/shared";
import { ProjectRows, QuickAddProject } from "./ProjectForms";

const SECTIONS = [
  { id: "account", label: "account" },
  { id: "projects", label: "projects" },
  { id: "this-project", label: "this project" },
] as const;

export default function SettingsPage({ me, projects, current, onPick, onSignOut }: {
  me: MeDto; projects: ProjectDto[]; current: ProjectDto; onPick: (id: string) => void; onSignOut: () => void;
}) {
  const jump = (id: string) => (e: React.MouseEvent) => {
    e.preventDefault(); // the address bar's # is used for tabs, so jump without changing it
    document.getElementById(id)?.scrollIntoView({ block: "start" });
  };

  return (
    <div className="settings">
      <nav className="index" aria-label="Settings sections">
        {SECTIONS.map((s) => <a key={s.id} href="#/settings" onClick={jump(s.id)}>{s.label}</a>)}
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
      </div>
    </div>
  );
}
