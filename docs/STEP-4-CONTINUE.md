# Step 4: merge screen and merge commit

## Goal
Build the merge compare and merge flow exactly as `docs/mockup/Merge.dc.html` shows.

## Scope
- Compare the source branch against the target branch using merge-base and three-way merge.
- Show clean incoming changes, field conflicts and edit-versus-delete conflicts.
- Require every conflict to have a resolution before merge.
- Create one merge commit with both parent commits.
- Mark the source branch merged and preserve execution/evidence data.
- Target head moves only by compare-and-swap.
- Preserve all Step 3 behavior.

## Status
| Item | State |
|---|---|
| Planning-engine merge APIs | written and tested |
| Shared merge DTOs | complete |
| Merge preview API | complete |
| Merge commit API | complete |
| Merge UI | complete |
| API/E2E/QA/PR docs | complete |

Continue at: Step 5 execution (Kanban, task detail, Pomodoro and evidence).
