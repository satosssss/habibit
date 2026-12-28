# Cycle tracker (opt-in, Calendar only)

Date: 2026-12-11. Owner request: an optional period tracker for the owner's girlfriend, to track her period and
understand her mood swings. It lives only in Calendar and is invisible unless switched on in Settings.

## Intent
- She logs period days and, optionally, a mood and a few feelings for any past day or today.
- The app predicts her next period from her own cycles and shades each day's phase.
- Generic phase notes explain common mood changes until her own history shows real patterns (after 3 full cycles).

## Goals, non-goals, anti-goals
- Goals: opt-in, private, calm, accurate arithmetic, no effect on habit tracking.
- Non-goals: contraception, medical advice, symptom diagnosis, reminders/notifications, sync, sharing, AI.
- Anti-goals (a failure even if it "works"): cycle data showing anywhere outside Calendar's Cycle view and its
  Settings panel; habit streaks, badges, coach, Insights, share card, export or the AI route ever reading it;
  wording that suggests any day is "safe" for unprotected sex; red or shaming copy.

## Approaches considered
1. **Separate module (picked).** Own Dexie table, own pure logic file, a Cycle view inside Calendar shown only when
   the device setting is on. Keeps the private data in one place that every other feature cannot reach.
2. Reuse habits (Period as yes/no, Mood as quantity). Rejected: it would appear on Home, the date strip, streaks,
   badges, coach and AI history.
3. Separate page or app. Rejected: breaks "strictly inside Calendar".

## Decisions
### Switch
- Settings gets a **Cycle tracking** panel with one chip toggle (`aria-pressed`). Off by default.
- The flag is device-local in `localStorage` (`habibit:cycle` = `on`), like the theme. It is never stored in the profile,
  because the profile's answers feed the AI route.
- Off hides the Cycle view and keeps the log. The panel offers **Delete cycle log** (confirmation, red) when data exists.
- Calendar shows `Month | Week | Cycle` only when on. If it is switched off while Cycle is open, Calendar falls back to Month.

### Data (Dexie v6, additive)
- Table `cycleDays`, primary key `date` (`YYYY-MM-DD`). Row: `{ date, flow?, mood?, tags?, updatedAt }`.
  - `flow`: `spotting | light | medium | heavy`. Spotting is shown but never counts as a period day.
  - `mood`: integer 1–5 (1 Rough, 2 Low, 3 Okay, 4 Good, 5 Great).
  - `tags`: subset of `cramps, headache, tired, bloated, cravings, irritable, anxious, sad, calm, energetic`, deduped, list order.
- A row with no flow, no mood and no tags is deleted, not stored.
- Not a sync kind: no `modifiedAt` hook, no tombstones. It never leaves the device.
- Writes reject invalid dates, future dates, unknown values (validated at the repo boundary).
- **Reset data** clears it in the same transaction. **Export JSON** never includes it. **Import JSON** never touches it.

### Prediction (`src/lib/cycle.ts`, pure, takes `today`)
- Period days: rows with flow light/medium/heavy. Consecutive period days, with at most one unlogged day between them,
  form one **period**. A period starting fewer than 15 days after the previous period's start belongs to the previous
  cycle (counted as period days, not a new cycle).
- Cycle length = start-to-start. Lengths outside 15–60 days are logging gaps: excluded from averages and not shaded.
- Usual cycle = rounded mean of the last 6 valid lengths, default 28. Usual period = rounded mean of the last 6 period
  lengths, clamped 1–10, default 5. With one period logged, copy says it is based on a typical 28-day cycle.
- Next start = last start + usual cycle. If today is after it: **late** by N days, and nothing is predicted ahead.
- Otherwise 3 cycles are predicted ahead (period days = start .. start + usual period − 1).
- For every cycle with a known or predicted next start S: ovulation = S − 14, fertile window = S − 19 .. S − 14.
  Premenstrual = S − 5 .. S − 1. Everything else in the cycle is follicular (before fertile) or luteal (after).
  Period always wins over a fertile overlap. Short cycles never put ovulation on or before the cycle's first day.
- Irregular: if 3+ valid lengths differ by more than 7 days, copy warns that predictions are rough.

### Cycle view (inside Calendar, shares the Month cursor)
- Today card: "Day N of your cycle", phase name, next period ("in about N days, Dec 30" / "expected today" / "N days
  later than usual"), and the phase's general mood note. Empty state when nothing is logged: one sentence and a
  **Log period** primary pill (opens today's sheet).
- Month grid, 44px cells. Each state has a shape, never colour alone:
  - period logged: pink fill, filled droplet; spotting: outline droplet;
  - predicted period: blush fill, dashed deep-purple border, outline droplet;
  - fertile (estimate): lavender fill, small purple dot; ovulation (estimate): lavender fill, purple egg icon;
  - lower-fertility (estimate): cream fill, no icon;
  - a logged mood or feeling: small plum dot in the corner; today: separate plum ring with offset.
- Past and today open the day sheet; future cells are not interactive. Each cell's `aria-label` names the date and state.
- Legend plus the note: "Fertile and lower-fertility days are estimates from your past cycles. They are not birth control."

### Day sheet (bottom sheet, like the exact-value sheet)
- Period chips (None, Spotting, Light, Medium, Heavy), Mood chips (5), Feelings chips (multi). One **Save** pill.
- Save writes one row (or deletes it when empty) and shows the Undo pill. Undo restores the exact previous row or
  absence and does nothing if the row changed again since (compares `updatedAt`).

### Patterns (her own history)
- Uses complete valid cycles only (the current cycle is excluded).
- Fewer than 3 complete cycles with a mood log: "Patterns appear after 3 full cycles with mood logs. So far: N of 3."
- Otherwise, per phase with at least 3 mood logs: typical mood word (rounded mean), days logged, and feelings logged on
  at least 40% of those days (and at least 2). The lowest phase is called out when it is 0.75+ below the overall mean.

### General mood notes (general, not medical)
- Period: "Energy can dip and cramps are common. Rest counts."
- Follicular: "Many people notice energy and mood lifting in the days after a period."
- Fertile: "Some people feel more social or confident around ovulation."
- Luteal: "Mood is often steady here. Energy may start to ease."
- Premenstrual: "Irritability, low mood, bloating or cravings are common in the days before a period. It's hormones, not you."
- Shown with "Everyone is different. Your own patterns appear after a few cycles."

## Left to the builder
Component split, exact Tailwind classes within the design rules, test names.

## Calls I made (not discussed with the owner)
Device-local switch; export excludes the log; reset includes it; spotting is not a period; 15–60 day validity; the
tag list and mood words; no reminders. All easy to change.

## Amendment 2026-12-12: forecast marks and self-correcting predictions
Owner request: broken-circle marks for the predicted period, and marks for when it really came, so a mismatch is visible
and the next prediction adjusts. Picked approach: derive old forecasts from her logs (no new storage).

- **Forecast replay.** For each logged cycle `i >= 1` with a valid length (15 to 60 days), recompute the usual cycle and period
  length from cycles `0..i-1` only. `forecast = start(i-1) + usualCycle`. A shift is `{ forecast, actual, days }` with
  `days = actual - forecast` (positive = later). Fixing or deleting an old log changes the replay, which is correct.
- **Expected overlay** (separate from phase marks, so phases stay accurate):
  - `passed`: a day inside a past forecast's period span that was not logged as a period day and is not after today.
  - `pending`: while the period is late, the expected span (usual period length, from the expected start) up to today.
  - When logged days cover the whole forecast span (on time), nothing extra is drawn.
- **Stale:** more than 60 days since the last logged start. Predictions pause (no pending marks) and the card asks for the
  latest period instead of counting "days late".
- **Look:** every cycle cell is a 44px circle. Expected and predicted days have a dashed circle outline (predicted and pending
  also blush fill, passed has none). Logged period days are solid pink with a droplet. Labels say what happened.
- **Today card:** states how the last period compared with its forecast and how many cycles predictions now use.
  One primary action: `Period started today` (due within 2 days or late), `Period continues today` (yesterday was a
  period day), else `Log today`. The quick actions save a medium flow (or yesterday's flow), keep any mood and feelings
  already logged for the day, and offer Undo. A quiet `Add details` opens the full sheet.

## Amendment 2026-12-13: tutorial, Help, and one "Log a period" form
Owner requests: a first-time pop-up tutorial inside Calendar, a Help button to reopen it, a way to input the last
2 or 3 past periods quickly, and a "Start of period" button for a start that does not follow the prediction.
Owner approved: one shared form, opened from three places.

### Log a period (sheet)
- Fields: **start** (Today, Yesterday, or a date input capped at today), **days** (stepper), **flow** (Light, Medium, Heavy).
- Defaults: start today, 1 day, Medium. For a past start, days default to her usual period length. Days never reach past today
  and never exceed 10 (`MAX_PERIOD_DAYS`). A start older than 10 years is refused.
- One Save writes the whole range. Days she already logged keep their mood and feelings and keep an existing period flow.
  One Undo restores the whole range, and refuses (changing nothing) if any day changed since.
- A start within 15 days of an existing period is allowed. The sheet says so first: runs that touch are joined into one
  period, and a start under 15 days from another counts as the same cycle.
- Opened from: the **Start of period** button on the Today card, the empty and paused cards (**Log period**), and the last
  step of the tutorial (**Add my periods**). The due-or-late one-tap **Period started today** stays as it is.

### Tutorial and Help
- Pop-up (`Sheet`) of 3 steps, each with a title, short body and "Step n of 3": what the Cycle view does; how to add her last
  2 or 3 periods (2 give one cycle length, 3 give an average of two); the monthly routine and how to read the dashed circles,
  including that fertile days are estimates and not birth control.
- Shown once, automatically, the first time Cycle is opened on this device. Seen-flag: `localStorage` `habibit:cycle-help` =
  `seen`, set whenever it is closed (Skip, Done, Close, Escape, backdrop), with a session fallback when storage is blocked.
- Steps 1 and 2 have Next and Skip; every step after the first has Back. The last step's primary is **Add my periods**,
  with **Done** beside it.
- A **Help** button at the top of the Cycle view reopens it any time, and never changes the seen flag back.
- Shown only in the Cycle view, never in Month or Week.
