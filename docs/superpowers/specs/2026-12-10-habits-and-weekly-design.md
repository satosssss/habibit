# Habits screen upgrade, archive, and the Weekly overview — design
Date: 2026-12-10
Status: binding for implementation
Builds on: `2026-12-09-ui-refresh-design.md`, `2026-12-10-habit-row-design.md`. Reference: an "AI Habit Tracker" layout
(weekly grid, searchable habit list with per-habit stats), borrowed for layout and ideas only, in our palette.
Out of scope by the owner's choice: the AI suggestions modal.

## Goals
1. A Habits screen you can search, filter, archive from, and read at a glance (streak, best, total).
2. A Weekly overview (habits x 7 days) inside Calendar, with week summary cards.
3. Archiving that never corrupts history.

## Archive: why "pauses", not a flag
A single `archived` flag cannot be undone safely. Clearing it makes every day the habit sat archived count as
scheduled-and-missed, which silently lowers rates and breaks streaks. So a habit carries `pauses?: { from, to? }[]`,
date keys, half-open `[from, to)`. Archive opens a pause (`from` = today); restore closes it (`to` = today). Archiving
and restoring again adds another pause. Rules:
- **P1** A paused day is not scheduled for that habit (`isScheduled` is false), so rates, perfect days, coach windows and
  challenges ignore it. A completion logged on a paused day still counts as a bonus completion, as any off-schedule one does.
- **P2** Paused days neither count toward nor break the habit's streak (they behave like unscheduled weekdays).
- **P3** Archived (an open pause) habits do not appear on Home, the coach, the challenge picker, streak summaries or AI
  prompts. Weekly shows a habit in any week it was scheduled on at least one day, so a week from before the archive keeps it and
  later weeks do not; a completion logged on a paused day still shows as done there. Their history stays in Calendar, Insights
  and the heatmap for the days before the archive.
- **P4** Archive and restore on the same day cancel out (the empty pause is removed).
- **P5** `pauses` survives export and import, validated and repaired (bad entries dropped, never rejecting the file),
  and survives editing the habit in the form.
- **P6** Deleting is separate and unchanged (confirm, removes history, leaves tombstones).
- No Dexie version bump: `pauses` is an unindexed optional field; writes stamp `modifiedAt` as usual.

## Habits screen
- Toolbar: search (name, category, intention), category select, **Active n | Archived n** tabs, **New habit**.
- Each row: icon, name, category chip, frequency, and a stats line (current streak, best streak, total completions); actions
  Edit, Archive (or Restore on the Archived tab) and Delete, each a 44px target. Archive and Restore offer the Undo pill.
- Reordering (drag, or up/down) moves behind a **Reorder** switch so rows are not crowded by four icon buttons.
- Empty states: no habits, no search results, nothing archived. Delete keeps its confirm step.

## Weekly overview (inside Calendar)
- A **Month | Week** switch at the top of Calendar. Month is unchanged. Week shows Monday to Sunday.
- Summary cards: **Week rate** (done of scheduled so far this week), **Completions** (incl. bonus), **Best day**, **Top habit**.
- Grid: one row per habit that was active that week; each day is a button: done (accent check), partial (outline, for quantity or
  timer), not done (empty), not scheduled (dim, not interactive), future (locked). Tapping toggles done and not done exactly like
  the check on Home (full target / zero), with the same Undo pill.
- Week arrows, a "This week" jump, and a range label ("Apr 27 - May 3, 2026"). The next arrow stops at the current week.
- Phones: each habit is a row with its name above seven day buttons; wide screens use a table-like layout.
  Day buttons are 44px where space allows and never below 38px at 320px.

## Shared write path
Home's write logic (put, celebrate or Undo toast, evaluate challenges and badges) moves to one function used by Home and
Weekly, so a tick behaves identically everywhere.

## Tests and verification
Unit: pauses, `isScheduled`, streaks, per-habit stats, import/export, archive/restore, filters on every consumer, search and
filter logic, week maths. Component: Habits screen, Weekly grid, Calendar switch. Browser: archive, restore, history intact,
weekly toggle plus Undo, 390/360/320px, light and dark.

## As built (differences from the plan above)
- Weekly's Previous arrow stops at the week of the oldest habit, since older weeks can only be empty.
- Day cells: 44px tall always; 47px wide at 390px, 43px at 360px and 37px at 320px (above the 24px WCAG 2.2 minimum, below
  our 44px rule at 320px only; accepted so seven days fit without scrolling).
- The Habits screen shows plain "Active" / "Archived" labels until the data loads, then the counts.
- Reorder is only offered on the unfiltered Active list with at least two habits, so hidden habits never get colliding orders.
- Archive and Restore Undo use `restorePauses`: it puts the pauses back only while the habit still holds the ones that change wrote.
- The AI suggestions modal from the reference was left out at the owner's request.
