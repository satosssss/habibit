# Date strip: rounded squares with a progress outline

Date: 2026-12-11. Screens: Home (`/home`, `/today/<today>`). Component: `src/components/DateStrip.tsx`.

## Problem
The strip showed circles joined by pink connector lines. You could not tell how far along each day was.

## Decisions
- Each day is a uniform rounded square (`aspect-square`, `rounded-2xl`, max 56px) that holds the weekday and the date.
- The square's border is the progress indicator: an SVG `rect` with `pathLength=100` and
  `stroke-dasharray = "<pct> <100-pct>"`, drawn clockwise. The ratio is completed / scheduled habits for that day
  (`src/lib/dayProgress.ts`, counts from `buildDayStats`, the same rules as every other rate).
- States (`data-progress-state`):
  - `none`: nothing scheduled. Neutral outline. Nothing is divided, so a zero count can't produce NaN.
  - `empty`: 0%. Gray outline (`--color-edge-soft`).
  - `partial`: 1–99%. Purple arc (`--color-brand`, 4.4:1 on white, so it counts as a UI part) on a gray track.
  - `complete`: 100%. Full pink outline (`--color-accent`), blush tint and a check icon, so the state never relies on colour alone.
  - `future`: locked, no progress.
- Bonus completions on days a habit isn't scheduled don't count toward the ratio, which is clamped to 0–1.
- The selected day gets a separate outer ring (`ring-2 ring-[var(--color-fg)] ring-offset-2`) so it can't be read as progress.
- Screen readers hear "N of M habits done" or "No habits scheduled" through `aria-describedby`. The button label stays the date key.
- Strip counts always cover the real week, so today keeps its own outline when an earlier day is selected.
- The pink connector lines were removed.

## Behaviour unchanged
Tapping a past day still opens its day note (`/today/<date>`), today still goes to `/home`, and future days are disabled.

## Tests
`dayProgress.test.ts`, `DateStrip.test.tsx` (21), 6 strip tests in `HomeScreen.test.tsx`, and the tap-target pin in `tapTargets.test.ts`.
Seven deliberate-break checks were all caught.

## Verified in a real browser (light and dark)
At 390px the outlines match IndexedDB exactly. A tick updates today's arc immediately, and Undo restores it.
Cells measure 45 × 45 px at 390px and 41 × 44 at 360px. At 320px they are 35 × 44: seven 44px squares can't fit,
but this is above the WCAG 2.5.8 24px minimum and no worse than the old circles.
Not checked: Safari and iOS.
