# Mockup map: which board belongs to which step

Open `docs/mockup/index.html` and click a board. The boards are static exports, so nothing responds when clicked. Sample data (names, dates, subject colours) is invented; do not copy it into the product.

| Board | File | Route or place | Build step | Notes |
|---|---|---|---|---|
| Sign in | `SignIn.dc.html` | sign-in screen | 1 (done) | Google button visible, disabled when the server has no Google keys |
| First project | `FirstProject.dc.html` | no project yet | 1 (done) | one quick-add line |
| Settings and data privacy | `Settings.dc.html` | `#/settings` | 1 (account, projects, this project: done); 6 and 8 for the rest | time and dates, Pomodoro, notifications, AI and privacy come later |
| Timeline | `Main.dc.html` | `#/timeline` | **3** | build the quick-add, toolbar, axis and lanes. The task lists and log under the lanes belong to step 5 |
| Timeline: branch and edit | `TimelineEdit.dc.html` | `#/timeline` | **3** | new-branch form, task editor, history |
| Timeline states | `TimelineStates.dc.html` | `#/timeline` | **3** | empty, no dates, refused save, viewer, loading and error |
| Compare and merge | `Merge.dc.html` | branch compare | 4 | uses the engine's merge result |
| Kanban | `Kanban.dc.html` | `#/kanban` | 5 | |
| Task detail | `TaskDetail.dc.html` | task page | 5 | evidence, subtasks, plan history |
| Pomodoro | `Pomodoro.dc.html` | `#/pomodoro` | 5 | click anywhere or press space to start |
| Activity | `Activity.dc.html` | `#/activity` | 5 | inbox style |
| Members and permissions | `Members.dc.html` | `#/members` | 6 | |
| Integrations | `Integrations.dc.html` | `#/integrations` | 7 | one screen for all connections |
| AI planner | `Planner.dc.html` | planner | 8 | opt-in AI, local model first |
| Backlog | `Backlog.dc.html` | `#/backlog` | 9 | |
| Sprints | `Sprints.dc.html` | `#/sprints` | 9 | |

## Decisions that are not obvious from the boards

- The boards colour tasks by subject (lit, esl, geo). The product has no subjects, so the app uses neutral bars. Do not add a subject field.
- The "?" help button in the boards' navigation is not built yet. Leave it out until Claude says what it does.
- Sign out lives in Settings, in the account box, not in the navigation.
- On a branch lane, grey bars match main, coloured bars changed on this branch, and dashed bars exist only on this branch.
- The top-bar project name is a link to settings; switching projects happens in Settings, under projects.
- Anything the boards show with `@assignee` waits for the Members screen (step 6): there is only one person per project until then.
