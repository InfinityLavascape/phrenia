# Planning engine: what it does and how it is tested

The engine is plain TypeScript with no database, no network and no clock. It decides three things: what a merge produces, which changes need a person's decision, and which plans look impossible. It never changes a plan by itself.

## Rules in one place

- **Merge** compares the shared starting plan (base), the plan being merged into (ours) and the plan coming in (theirs), task by task and field by field.
- Only one side changed a field: that change goes in. Both made the same change: it goes in. Different fields of one task: both go in.
- The same field changed to different values: a **conflict**, left out until a person picks ours, theirs or a new value.
- One side removed a task the other edited: a **conflict**: keep or remove.
- **Dependencies merge as sets**: additions and removals from both sides are kept. An empty set and a missing set are the same thing.
- The subtask list is one field for now: if both sides change it, it is a conflict.
- **Applying** a merge throws if any conflict has no choice, so a merge is never half applied.
- **Merge base**: the newest commit both branches share. Two equally good ones are flagged as ambiguous; unrelated histories merge against an empty plan.
- **Scheduling warnings** (never fixed automatically): overlap for the same person (unless marked parallel), planned past the deadline, starting before a task it waits for, clashing with the person's busy time, and outside its sprint. A date-only value covers its whole day (UTC).

## The test scenarios

### src/properties.test.ts (`src/properties.test.ts`, 9 tests)

- merge properties: merging a branch with itself changes nothing
- merge properties: if only one side changed, the result is that side (fast forward)
- merge properties: conflicts do not depend on which side is called ours
- merge properties: is deterministic
- merge properties: resolving every conflict one way never throws and keeps that side's value
- merge properties: applying with a missing choice always throws, so nothing is half applied
- merge properties: edits to different tasks never conflict and both survive
- merge properties: never invents or loses tasks: every merged task came from ours or theirs
- merge base properties: the base is an ancestor of both commits, and it is symmetric

### src/sets-and-incoming.test.ts (`src/sets-and-incoming.test.ts`, 9 tests)

- dependencies merge as sets: keeps additions and removals from both sides
- dependencies merge as sets: a removal on one side wins over keeping on the other
- dependencies merge as sets: treats an empty set and a missing set as the same
- dependencies merge as sets: is the same whichever side is ours
- incoming changes (what 'combine automatically' counts): marks clean changes applied and clashing ones conflict
- resolution helpers: lists what still needs a choice
- resolution helpers: resolveAll picks one side everywhere
- resolution helpers: rejects a delete choice on a field conflict
- resolution helpers: is deterministic: same inputs, same output

### src/index.test.ts (`src/index.test.ts`, 14 tests)

- threeWayMerge: takes the only side that changed
- threeWayMerge: combines changes to different fields of one task
- threeWayMerge: flags the same field changed to different values
- threeWayMerge: does not flag the same change on both sides
- threeWayMerge: flags edit versus delete, and removes an untouched deleted task
- threeWayMerge: keeps a task added on one side
- threeWayMerge: merging a branch with itself changes nothing
- threeWayMerge: merge(base, A, base) equals A
- applyResolutions: refuses to apply while a conflict is unresolved
- applyResolutions: applies ours, theirs or a custom value
- applyResolutions: resolves edit versus delete
- diffPlans and scheduling: lists added, removed and changed tasks
- diffPlans and scheduling: warns about overlapping windows for the same assignee only
- diffPlans and scheduling: warns when a window ends after its deadline

### src/scheduling.test.ts (`src/scheduling.test.ts`, 8 tests)

- scheduling warnings: treats date-only windows as whole days: touching days overlap, adjacent days do not
- scheduling warnings: lets tasks overlap when someone else does them, or when marked parallel
- scheduling warnings: a date-only deadline allows work through the end of that day
- scheduling warnings: warns when a task starts before the task it depends on ends
- scheduling warnings: ignores a dependency that is not planned
- scheduling warnings: warns about calendar busy times of the assignee only
- scheduling warnings: warns when a task is scheduled outside its sprint, without moving anything
- scheduling warnings: skips tasks that are not in the plan, and tasks without a readable window

### src/graph.test.ts (`src/graph.test.ts`, 6 tests)

- commit graph: finds ancestors including the commit itself
- commit graph: merge base of main and a branch is where it branched
- commit graph: detects a fast forward
- commit graph: after a merge commit the next base is the merge point, not the old branch point
- commit graph: flags two equally good bases (criss-cross merges)
- commit graph: returns no base for unrelated histories, and throws on unknown commits

## Run a merge by hand

`pnpm scenario <name> [ours|theirs]` merges a scenario file from `packages/planning-engine/scenarios` and prints what happens. The optional word says which side wins every conflict (default `ours`, meaning the plan being merged into). You can edit the JSON files to make your own cases.

### `pnpm scenario exam-week`

This is the same plan as the mockup's Compare and merge screen.

```
the exam week plan (exam-week into main)

combine automatically: 3 task(s), 4 change(s) from exam-week
  calc revision: added
  geo exam thesis: windowEnd, windowStart
  lit worksheet: assigneeId

need your decision: 2
  geo exam thesis · deadline: main 2026-12-14 · exam-week 2026-12-17 (before: 2026-12-12)
  poster draft · edited on main, removed on exam-week

result when every conflict goes to main:
  calc revision: plannedMinutes=240  assigneeId=you  windowStart=2026-12-05  windowEnd=2026-12-08
  esl challenge 5: assigneeId=you  plannedMinutes=180  windowStart=2026-12-06  windowEnd=2026-12-08
  geo exam thesis: assigneeId=linh  windowEnd=2026-12-17  windowStart=2026-12-06  deadline=2026-12-14
  lit worksheet: assigneeId=minh  priority=p1  windowEnd=2026-11-27  windowStart=2026-11-26
  poster draft: plannedMinutes=180  windowStart=2026-12-08  windowEnd=2026-12-10

scheduling warnings after the merge (never fixed automatically): 2
  geo exam thesis is planned past its deadline
  calc revision and esl challenge 5 overlap for you
```

### `pnpm scenario clean-merge`

A branch that only touches other tasks, so nothing needs a decision.

```
a branch that only touches other tasks (split-geo into main)

combine automatically: 2 task(s), 2 change(s) from split-geo
  geo exam thesis: windowStart
  lit essay draft: added

need your decision: 0

result when every conflict goes to main:
  esl challenge 5: assigneeId=you  deadline=2026-12-10  windowEnd=2026-12-05  windowStart=2026-12-02
  geo exam thesis: assigneeId=linh  deadline=2026-12-14  windowEnd=2026-12-14  windowStart=2026-12-08
  lit essay draft: deadline=2026-12-09  windowStart=2026-12-05  windowEnd=2026-12-09  assigneeId=minh

scheduling warnings after the merge (never fixed automatically): 0
```

### `pnpm scenario dependencies`

Two people edit what a task waits for, and both edits are kept.

```
two people edit what a task waits for (plan-b into main)

combine automatically: 1 task(s), 1 change(s) from plan-b
  write up: dependsOn

need your decision: 0

result when every conflict goes to main:
  clean data: windowStart=2026-12-01  windowEnd=2026-12-04  assigneeId=you
  plot results: windowStart=2026-12-05  windowEnd=2026-12-08  assigneeId=you
  read papers: windowStart=2026-12-11  windowEnd=2026-12-13  assigneeId=linh
  write up: assigneeId=you  dependsOn=[plot, read]  windowEnd=2026-12-12  windowStart=2026-12-10

scheduling warnings after the merge (never fixed automatically): 1
  write up starts before read papers is done
```

### `pnpm scenario exam-week theirs`

Same merge, but every conflict goes to exam-week. The deadline becomes 2026-12-17, the poster draft is removed, and the 'past its deadline' warning disappears.

```
the exam week plan (exam-week into main)

combine automatically: 3 task(s), 4 change(s) from exam-week
  calc revision: added
  geo exam thesis: windowEnd, windowStart
  lit worksheet: assigneeId

need your decision: 2
  geo exam thesis · deadline: main 2026-12-14 · exam-week 2026-12-17 (before: 2026-12-12)
  poster draft · edited on main, removed on exam-week

result when every conflict goes to exam-week:
  calc revision: plannedMinutes=240  assigneeId=you  windowStart=2026-12-05  windowEnd=2026-12-08
  esl challenge 5: assigneeId=you  plannedMinutes=180  windowStart=2026-12-06  windowEnd=2026-12-08
  geo exam thesis: assigneeId=linh  windowEnd=2026-12-17  windowStart=2026-12-06  deadline=2026-12-17
  lit worksheet: assigneeId=minh  priority=p1  windowEnd=2026-11-27  windowStart=2026-11-26

scheduling warnings after the merge (never fixed automatically): 1
  calc revision and esl challenge 5 overlap for you
```
