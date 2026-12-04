import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { NAV_TABS, type MeDto, type NavTab } from "@phrenia/shared";
import { authCall } from "./api";
import { tabFromHash } from "./nav";
import { QuickAddProject } from "./ProjectForms";
import SettingsPage from "./SettingsPage";
import TimelinePage from "./TimelinePage";
import MergePage from "./MergePage";
import { ActivityPage, KanbanPage, PomodoroPage, TaskDetailPage } from "./ExecutionPages";
import MembersPage from "./MembersPage";
import IntegrationsPage from "./IntegrationsPage";
import AiPlannerPage from "./AiPlannerPage";
import BacklogPage from "./BacklogPage";
import SprintsPage from "./SprintsPage";
import { useProjects } from "./queries";

const STORE = "phrenia.projectId";

export default function Shell({ me }: { me: MeDto }) {
  const qc = useQueryClient();
  const projects = useProjects(true);
  const [tab, setTab] = useState<NavTab>(() => tabFromHash(window.location.hash));
  const [pickedId, setPickedId] = useState<string | null>(() => localStorage.getItem(STORE));
  const [mergeRoute, setMergeRoute] = useState<RegExpMatchArray | null>(() =>
    window.location.hash.match(/^#\/merge\/([^/]+)\/([^/]+)/),
  );
  const [taskRoute, setTaskRoute] = useState<RegExpMatchArray | null>(() =>
    window.location.hash.match(/^#\/task\/([^/]+)/),
  );
  const [plannerRoute, setPlannerRoute] = useState(() => window.location.hash === "#/planner");

  useEffect(() => {
    const onHash = () => {
      setTab(tabFromHash(window.location.hash));
      setMergeRoute(window.location.hash.match(/^#\/merge\/([^/]+)\/([^/]+)/));
      setTaskRoute(window.location.hash.match(/^#\/task\/([^/]+)/));
      setPlannerRoute(window.location.hash === "#/planner");
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const list = projects.data ?? [];
  const current = list.find((p) => p.id === pickedId) ?? list[0];
  const pick = (id: string) => { localStorage.setItem(STORE, id); setPickedId(id); };

  async function signOut() {
    await authCall("/api/auth/sign-out", {});
    localStorage.removeItem(STORE);
    await qc.invalidateQueries({ queryKey: ["me"] });
    qc.removeQueries({ queryKey: ["projects"] });
  }

  return (
    <div className="page">
      <a className="skip" href="#content">Skip to content</a>
      <nav className="nav" aria-label="Project">
        <span className="brand">phrenia</span>
        <a href="#/settings" style={{ color: "var(--dim)" }}>/ {current?.name ?? "no project yet"}</a>
        <span style={{ flex: 1 }} />
        {NAV_TABS.map((t) => (
          <a key={t} href={`#/${t}`} aria-current={t === tab ? "page" : undefined}>{t}</a>
        ))}
      </nav>

      <main id="content" className="main">
        {projects.isPending ? (
          <p role="status" className="dim">loading...</p>
        ) : !current ? (
          <>
            <h1 style={{ fontSize: 13, fontWeight: 500, margin: 0 }}>welcome, {me.user.name}</h1>
            <p className="dim" style={{ margin: "4px 0 22px" }}>start with a project. everything else in phrenia lives inside one.</p>
            <QuickAddProject id="first-project" label="first project" placeholder="name your first project and hit enter... (e.g. term project)" hint="you can add more later in settings, under projects." onCreated={(p) => pick(p.id)} />
          </>
        ) : mergeRoute ? (
          <>
            <h1 className="sr-only">merge</h1>
            <MergePage project={current} sourceId={mergeRoute[1]!} targetId={mergeRoute[2]!} />
          </>
        ) : plannerRoute ? (
          <>
            <h1 className="sr-only">AI planner</h1>
            <AiPlannerPage projectId={current.id} />
          </>
        ) : taskRoute ? (
          <>
            <h1 className="sr-only">task detail</h1>
            <TaskDetailPage project={current} taskId={taskRoute[1]!} />
          </>
        ) : tab === "settings" ? (
          <>
            <h1 className="sr-only">settings</h1>
            <SettingsPage me={me} projects={list} current={current} onPick={pick} onSignOut={signOut} />
          </>
        ) : (
          <>
            <h1 className="sr-only">{tab}</h1>
            {tab === "timeline" ? <TimelinePage project={current} /> :
              tab === "kanban" ? <KanbanPage project={current} /> :
              tab === "pomodoro" ? <PomodoroPage project={current} /> :
              tab === "activity" ? <ActivityPage project={current} /> :
              tab === "backlog" ? <BacklogPage project={current} /> :
              tab === "sprints" ? <SprintsPage project={current} /> :
              tab === "integrations" ? <IntegrationsPage project={current} /> :
              tab === "members" ? <MembersPage project={current} /> :
              <p className="dim">{current.name}: this tab arrives in a later build step.</p>}
          </>
        )}
      </main>
    </div>
  );
}
