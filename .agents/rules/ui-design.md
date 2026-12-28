---
trigger: glob
globs: "src/**/*.tsx, src/**/*.css"
description: "Habibit UI/UX design system: palette tokens, contrast rules, shapes, buttons, habit rows, Undo pill, cycle tracker, accessibility. Read before changing any screen, component or style."
---

# Habibit UI/UX design system

Every UI change in this repo follows this file. If a request conflicts with it, say so before building.
Status of each section is marked **[decided]** (from the owner's design sheets) or **[proposed]**
(my reading of them, to be confirmed). Anything under "Open decisions" must be asked, not guessed.

## 0. Where the app is today vs. where this file points
- Today the app uses an amber "glass" theme: `--color-accent: #f59e0b`, translucent cards, warm
  beige background. See `src/app/globals.css`.
- Target (this file): white, purple and pink. Flat white cards, soft lavender background, cat mascots,
  Duolingo-style friendliness. Reskin in small slices (spec → tests → build → browser check). **Do not
  change behavior while restyling.**
- **Done (branch `feat/ui-refresh`, spec `2026-12-09-ui-refresh-design.md`):** tokens for light and dark, outlined
  pill buttons, `.chip`, flat cards, floating phone nav, Home stat layout, blush coach card, numbered form sections,
  `--color-danger`. **Not done:** mascot art, habit-detail page, notes, reminder builder.
- Habitz (Figma community) is **reference only**: borrow button shape, nav and list ideas, never its colours or features.
- Tests assert some class names (for example `text-[var(--color-on-accent)]`). A reskin updates those
  tests in the same commit.

## 1. Color tokens [decided]
Never hard-code a hex in a component. Use the CSS variables in `globals.css`.

| Role | Hex | Use |
|---|---|---|
| Primary purple | `#7C5CFA` | Key UI, CTAs, focus elements |
| Accent pink | `#FF6B9E` | Streaks, badges, highlights |
| Surface white | `#FFFFFF` | Cards, containers, bottom sheets |
| Deep plum | `#2E224A` | Typography and primary text |
| Soft lavender | `#F7F4FC` | App background |
| Muted slate | `#6E6585` | Subtitles and inactive states |
| Warm amber | `#FFA94D` | Streak flames, gold trophies, coins |
| Lavender tint | `#EDE7FB` | Selected chips |
| Blush pink | `#FFE4EE` | Notification badges |
| Cream tint | `#FFF3D9` | Soft highlights |
| Periwinkle | `#E0D7F5` | Subtle card borders |
| Deep purple | `#532C9E` | Purple text on light backgrounds, pressed state (from the orange-tabby pairing) |
| Cat browns | `#FFF4D9` cream, `#C89D7C` brown | Mascot matching only |

**Implemented mapping (light):** `--color-accent` = pink `#FF6B9E` (buttons, selected chips, active tab, FAB),
`--color-on-accent` = plum `#2E224A`, `--color-accent-ink` = `#532C9E` (purple text and links), `--color-brand` = `#7C5CFA`
(focus ring, brand marks), `--color-bg` = `#F7F4FC`, `--color-fg` = `#2E224A`, `--color-subtle` = `#6E6585`,
`--color-line` = `#E0D7F5`, `--color-edge` = plum (control outlines), `--color-edge-soft` = slate (chip outlines),
`--color-shadow-ink` = plum (hard shadow), `--color-amber`, `--color-blush`, `--color-cream`, `--color-danger`.
`--color-muted`, `--color-panel`, `--color-line` and `--glass-*` are **surfaces and borders, never text colours**
(a test enforces this). Dark values live next to them in `globals.css`.

### Contrast rules (measured, WCAG 2.2 AA needs 4.5:1 normal text, 3:1 large text and UI parts)
| Pair | Ratio | Rule |
|---|---|---|
| Deep plum on white / lavender | 14.5 / 13.4 | Default body text |
| White on primary purple | **4.40** | Fails for normal text. Do not put small white text on `#7C5CFA`. Buttons use pink + plum instead |
| White on accent pink | **2.68** | **Never** white text on pink. Use deep plum (5.44) |
| Deep plum on primary purple | 3.30 | Do not use |
| Primary purple on white | 4.40 | Large text and icons only. For small purple text use deep purple `#532C9E` (9.45) |
| Primary purple on lavender tint | 3.65 | Icons and large text only |
| Muted slate on white / lavender / tint | 5.44 / 5.00 / 4.51 | OK for text |
| Amber on white | **1.90** | Decorative only. Never as text. Never the only signal |
| Periwinkle border on white | 1.38 | Decorative divider only. Interactive controls need a 3:1 edge, or a fill that gives it |
| Deep plum on blush / cream / periwinkle / amber | 12.2 / 13.2 / 10.5 / 7.6 | OK |

Never use color as the only signal. A completed habit also gets a check mark, a missed day also gets a shape.

## 2. Shape, spacing, type [decided: radii and pills; proposed: the rest]
- **Corners:** cards and containers 16–24 px (web has no "dp": 1 dp is 1 css px). Standard card is 20 px.
  Bottom sheets round the top corners at 24 px. Chips 12 px or pill.
- **CTAs are pills:** `border-radius: 999px`, 2px plum outline, 4px hard shadow (`box-shadow: 0 4px 0`). Primary is
  the pink accent with a plum label (white on pink fails contrast). Secondary is a white pill with the same outline.
  Press sinks 3px into the shadow. Destructive confirmations use red `bg-red-600` with a white label (4.8:1).
  Never set `min-height` on `.btn-*`: icon buttons sized `h-10 w-10` must stay round.
- **Touch targets:** at least 44 × 44 px, 8 px between neighbours.
- **Cards:** white fill, 1 px periwinkle border, soft shadow (`0 4px 16px rgba(46,34,74,.08)`), 16–20 px padding.
  No frosted-glass blur in the new theme.
- **Spacing scale:** 4, 8, 12, 16, 24, 32. Page gutter 16 px on mobile.
- **Fonts:** keep the vendored Outfit (headings) and DM Sans (body). Body 16 px, never below 14 px.
- **Section labels:** the small uppercase muted label above a group ("Theme", "Period", "Flow") is the `.eyebrow` class in
  `globals.css`. Never repeat its utilities; a test enforces it.
- **One primary CTA per screen.** Bottom-anchored on mobile, above the tab bar.

## 2b. Habit row anatomy [implemented, spec `2026-12-10-habit-row-design.md`]
- **One primary action per row:** yes/no = a check; quantity = a single **+1** (no minus; fix mistakes with Undo or the
  exact-value sheet); timer = **Play** plus a quiet check. At the target a quantity row shows the done check instead of +1.
- Progress is a **ring around the icon**. Habit colour lives only in the icon and ring. No coloured wash, no percent badge.
- The name wraps to two lines; streak and frequency share the line under it. Nothing overlays a control.
- Tapping the count area opens the exact-value sheet (big number, −/+, None/Half/Full, Save).
- Never reintroduce a second stepper or a badge over a control. A row that needs a third control needs a design change first.

## 2c. Habits screen and Weekly [implemented, spec `2026-12-10-habits-and-weekly-design.md`]
- Habits: search, category select, Active / Archived toggle with counts, opt-in Reorder, rows with streak, best and total, and
  labelled 44px actions (Edit, Archive or Restore, Delete). Archive and Restore offer the Undo pill.
- Archiving is stored as pause periods (`habit.pauses`), never a flag, so restoring cannot rewrite history. Every place that lists
  habits must respect `isPausedOn` / `isArchived` (Home, notes, coach, challenges, AI history already do).
- Weekly lives inside Calendar behind a Month | Week switch (keeps five phone tabs). A day cell toggles done like the Home check and
  shares the same write path (`writeHabitValue`) and Undo pill. Never add a second write path.

## 2d. Date strip [implemented, spec `2026-12-11-date-strip-progress-design.md`]
- Rounded squares with weekday and date. The border is an SVG progress outline of completed / scheduled habits.
- Nothing scheduled = neutral, 0% = gray, partial = purple brand arc, 100% = full pink outline, blush tint and a check.
- Selected = separate outer ring with an offset. Never style selection on the progress outline itself.
- Counts come from `buildDayStats` only. Bonus off-schedule completions never push the ratio past 1.

## 2e. Cycle tracker [implemented, spec `2026-12-11-cycle-tracker-design.md`]
- Opt-in, off by default. The switch is device-local (`habibit:cycle` in localStorage), never in the profile.
- Lives only in Calendar as a third `Cycle` option, rendered only when on. Never show cycle data on Home, Habits,
  Insights, badges, coach, share card, export, sync or the AI route.
- Every cycle day is a 44px circle with a shape: period = pink fill + droplet, fertile = lavender + dot, ovulation =
  lavender + egg, lower fertility = cream. A **dashed circle always means a period was predicted or expected there**:
  blush fill for predicted and for "late, not started yet", no fill for "was expected here, it came on another day".
- Old forecasts are replayed from her logs (never stored), so fixing a log fixes the marks. The Today card has one primary
  action: Period started today, Period continues today, or Log today. Never add a second primary. Fertile and lower-fertility are always labelled "estimate",
  with the "not birth control" note. Never call any day "safe".
- Late periods and low moods use calm copy. No red.
- **Help and first use:** a `Help` button sits at the top of the Cycle view. The 3-step tutorial opens by itself once per
  device (flag `habibit:cycle-help`, set whenever it is closed) and only inside Cycle, never in Month or Week.
- **One form for every period start:** `Log a period` (start date, days, flow). It opens from `Start of period`, from the
  empty and paused cards, and from the tutorial. It logs the whole range with one Undo. Never add a second way to enter a
  period range. The one-tap `Period started today` stays only for when the period is due or late.

## 3. Buttons, chips and interaction states [implemented]
- Choice buttons use `.chip` (pill, 2px slate outline, 44px minimum). Selected = pink fill + plum label, driven by
  `aria-pressed`. Do not hand-write selected styles on a toggle button.
- States for every control: default, hover (desktop), pressed (scale 0.97 plus `#532C9E` fill),
  focus-visible (3 px ring `#7C5CFA` with 2 px offset, never removed), disabled (60% opacity, no pointer),
  loading (label replaced, width kept, `aria-busy`).
- Loading and optimistic UI must never block the screen: data is local, so writes feel instant.
- Motion is short (150–250 ms) and honors `prefers-reduced-motion` (no scale, no confetti, fade only).
- Celebrations (confetti, trophy) are rare: first completion, perfect day, streak milestones, challenge win.

## 4. Undo snackbar [implemented for Home; pattern for the rest]
Used after any action the user might regret (complete or uncomplete a habit, archive, delete, reset a day).
- One at a time. A new snackbar replaces the old one. A completion keeps the celebration wording and adds Undo.
- Inverse pill (`--color-inverse` / `--color-on-inverse`) with a pink **Undo** pill (44 px), at `bottom-40` on phones so it
  clears the floating + (`bottom-24`) and the pill nav. The message wraps to two lines; it is never cut off.
- Lasts 6 seconds. Pauses while hovered or focused. Announced with `role="status"` (polite). Tapping the message dismisses
  it and keeps the change.
- **Reversible toggles** (tick/untick/+1/exact value): write immediately, Undo puts the entry back with `undoEntry`.
  It restores the exact previous state **including no entry at all** (removed, with a tombstone), and does nothing if the
  entry changed since (it never overwrites newer data). Works offline because everything is local.
- **Destructive actions** (delete habit, Reset data): defer the delete until the snackbar closes, so a
  tab close or crash inside the window loses nothing. Undo simply cancels. Deleting leaves tombstones, so
  never "restore" by re-inserting after the fact.
- Failed writes use the existing error banner, not the undo snackbar.

## 5. Offline and connection UI [decided in code, restyle only]
- The connection pill (`ConnectionStatus`) says "You're offline. Changes are saved on this device." and
  "Back online." Calm tone, blush or lavender tint, never red.
- Sync states, when sync ships: Syncing, Synced (time), Sync paused (sign in). Never block the app.
- Sign-in is optional. Never gate a screen behind it. Signed-out copy: "You're using Habibit without an account."

## 6. Onboarding [decided: step list; proposed: contents]
Four screens, then the first win. One question or one task per screen, a progress indicator, Back always
available, and "Skip for now" on every screen.

1. **Welcome:** mascot greets, asks the name, picks the cat companion. (Replaces today's "You" step.)
2. **Focus:** what the user wants to work on (tap chips such as Hydration, Study, Fitness, Mindfulness,
   Productivity, Finance). Maps to goals.
3. **Mad-Libs:** one fill-in sentence with tappable blanks, for example "I want to **\_\_\_** every **\_\_\_**
   so that **\_\_\_**. What usually gets in my way is **\_\_\_**." Replaces today's "Your day", "Goals"
   and "Obstacles" questions and fills the same profile fields.
4. **Starter Habits:** pick from suggested habits (the on-device or server suggestion, with templates as
   fallback). Ends by creating them and offering to tick the first one now.

Rules that already exist and must not break:
- All answers are saved as **one** profile row on finish, so Back/Next never half-write.
- Skip is allowed and still saves a valid profile.
- Only the answer surface and counts ever go to the AI route. Never the name or email.
- Works offline and anonymous. `/onboarding` and `/welcome` are in the offline cache list.
- An existing profile opens the same screens as an editor.

## 7. Mascots and illustrations [decided]
Four cats, each with a fixed role so the UI feels consistent:

| Cat | Color pairing | Personality and use |
|---|---|---|
| Cream Persian | `#FFF4D9` + `#7C5CFA` | Calm, grumpy-cute. Rest day, mindfulness, finance, missed day |
| White cat | `#FFFFFF` + `#FF6B9E` | Cheerful. Hydration, streak saved, encouragement |
| Orange tabby | `#FFA94D` + `#532C9E` | Energetic. Reminders, fitness, fire and streaks |
| Brown tabby | `#C89D7C` + `#7C5CFA` | Studious. Study, productivity, empty state, guidance |

State art: celebration (all four, trophy), reminder (orange, pink bell), streak saved (white, shield),
sleep or rest day (cream, pillow), empty state (brown, magnifier), oops or missed (cream and white).

Category icons: hydration, study/read, fitness, mindfulness, productivity, finance/save.

Rules:
- **Missed days are never shameful.** Copy is warm ("Oops, it happens. Want to start again?"), the cat
  looks sad, never angry. No red.
- Art is decorative: `alt=""` or `aria-hidden` unless it carries meaning that text does not.
- Each state needs text too. A cat alone never explains an empty or error state.
- Until real files exist, use the existing lucide icons and a neutral placeholder. Do not draw or
  generate new mascot art, and do not trace the reference sheets.

## 8. Layout [proposed]
- Mobile first. Floating pill nav (Home, Habits, Calendar, Insights, Settings) with labels, 12 px from the bottom and
  sides, 2px outline, hard shadow, 48 px tabs; the active tab is the pink accent. Tablet: icon rail. Desktop: labelled sidebar.
- Lists use white cards with 12 px gaps. Group by category with a small muted-slate heading.
- Empty states show the brown tabby, one sentence, one primary pill CTA.
- Dark theme: derived from the palette (deep plum-black `#17111F`, text `#F4F0FF`, same pink accent), pending owner
  confirmation (Open decision 2). Contrast is tested for both themes.

## 9. Accessibility checklist for every UI change
- Contrast per section 1. Target size 44 px. Visible focus ring. Logical tab order.
- Real `<button>` and `<a>`, labelled inputs, `aria-live` for toasts and status, `lang` set.
- Respect `prefers-reduced-motion` and 200% text zoom without clipping.
- State is never color-only.

## 10. How to build a UI slice here
1. Write or amend a dated spec in `docs/superpowers/specs/` (what and why, plus the screens touched).
2. Update tests first (class names, text, roles). Keep behavior tests unchanged.
3. Change tokens or components. No raw hex in components.
4. Gate: `npm run typecheck && npm run lint && npm test && npm run build`.
5. Check in a real browser (phone width and desktop, light mode, offline). Report anything not checked.

## Open decisions (ask the owner, do not guess)
1. ~~CTA contrast~~ **Resolved:** pink fill with plum label (5.4:1); purple is brand, focus and ink.
2. **Dark theme palette.** Derived by me, please confirm or supply the real one.
3. **Mascot files.** Need SVG or PNG with transparent backgrounds, one per cat pose, state and category.
4. **Onboarding copy.** Exact Mad-Libs sentence, chip lists, and whether the cat choice replaces today's avatars.
5. **Fonts.** The sheets show a rounded sans. Keep Outfit and DM Sans, or switch.
