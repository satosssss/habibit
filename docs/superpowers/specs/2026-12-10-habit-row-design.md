# Habit row, exact-value sheet and Undo pill — design
Date: 2026-12-10
Status: binding for implementation
Builds on: `2026-12-09-ui-refresh-design.md`. Reference: Habitz (one clear action per row, progress around the icon).
Decided with the owner: quantity uses a single **+1** with an **Undo pill**; **no swipe-to-log** in v1.

## Problem
A quantity row carried four controls (minus, plus, a percent ring that opened the exact-value sheet, a check), names and
descriptions were cut off ("Burn Cal…", "Every day, …"), the streak badge sat on top of the check, and each row used a
different coloured wash. It was unclear what each control did.

## Decisions
- **R1 — One primary action per row.**
  - yes/no: a check (44px). Done = accent fill and plum check; open = quiet outlined circle.
  - quantity: one **+1** pill. At the target the +1 is replaced by the done check, which unticks. There is no minus button.
  - timer: **Play** (pink pill while open), plus a quiet check so a timer habit can still be marked done by hand.
    When done, the accent moves to the check and Play stays available as a quiet outlined button.
- **R2 — Progress is a ring around the icon.** The habit colour appears only in the icon and the ring. The coloured
  wash and the percent badge are gone.
- **R3 — Nothing is cut off or overlapped.** The name wraps to two lines; the streak and frequency share one line under
  it and the frequency wraps too; the streak is inline, never an overlay.
- **R4 — Exact counts.** Tapping the count area (icon, name, count) opens the exact-value sheet. Its accessible names
  are unchanged (`Set exact value for X`, plus `, N of M unit, completed`).
- **R5 — Exact-value sheet.** A big readout (`4 / 8 cups`), a `−` and `+` stepper around the input, quick amounts
  `None`, `Half` and `Full` (Half hidden when it would duplicate None or Full). Quick amounts and steppers only change the
  draft; **Save** writes. Validation, error text, `max`, 16px input and the Enter key are unchanged. The steppers' names
  avoid the word "amount" so the input stays uniquely labelled.
- **R6 — One toast slot, with Undo.** Every change that goes through Home (+1, tick, untick, exact value) shows a toast
  for 6 seconds: a completion keeps "Nice work — X is done!" (test id `completion-toast`); anything else says where the
  count is now or "X marked not done" (test id `undo-toast`). A new toast replaces the old one. Hover or keyboard focus
  pauses the countdown. A failed write shows the error banner and no toast. A write that changes nothing shows nothing.
- **R7 — Undo is exact and safe.** Undo puts the entry back as it was before that one change, including **no entry at all**
  (the entry is removed, with a tombstone, instead of leaving a recorded zero). It only acts while the entry still holds the
  value that change wrote; if anything touched it since, Undo does nothing. A badge or challenge win that was already
  awarded is not taken back.
- **R8 — Toast look.** An inverse pill (deep plum in light, lavender in dark) with a pink Undo pill, sitting at
  `bottom-40` on phones so it clears the floating + button (`bottom-24`, 56px) and the pill nav.

## Not in this slice
Swipe to log; a "completed" section; a habit-detail page; changing how Calendar, Insights or the timer sheet work.

## Tests
`HabitRow.test.tsx` (22), `ValueSheet.test.tsx` (21), `undoToast.test.ts`, `undoEntry.test.ts`, `CompletionToast.test.tsx`,
and the Home flows in `HomeScreen.test.tsx` (+1, completion, untick, exact value, past day, changed-since, failed write,
no-op). `tapTargets.test.ts` now requires 44px row controls.

## Verified in a real browser (390, 360, 320px; light and dark)
+1 and Undo restore the stored value or absence; the fifth +1 celebrates and offers Undo; the exact-value sheet steppers and
Full/Save; untick and Undo; dismiss keeps the change; the toast expires after about 6 seconds and holds under focus; every
row control is at least 44px with no row or page overflow.
