# UI refresh — palette, buttons, nav, forms — design
Date: 2026-12-09
Status: binding for implementation
Inputs: the owner's palette sheet and cat sheets; the Habitz community design (reference only).
Rules file: `.agents/rules/ui-design.md` (was `.kiro/steering/`) (kept in step with this spec).

## Goal
Make the app feel friendlier and more consistent: white, purple and pink; outlined pill buttons with a hard
shadow; a floating phone nav; numbered form sections. **Nothing about data, routes or behavior changes.**
Insights and Calendar keep their structure and only pick up the new tokens.

## Non-goals
- No new screens or features (the Habitz habit-detail page, notes and reminder builder are not built).
- No mascot art yet (no files supplied). No change to the data model, sync, auth or offline code.
- No new fonts. Outfit and DM Sans stay.

## Decisions
- **U1 — Keep the foundation.** Every class name, the glass mechanism, the layers, the fallbacks and the
  reduced-motion rules stay. Only token values and the button/card/chip styling moved. Tokens are the single source:
  components never hard-code a hex.
- **U2 — Pink buttons, purple brand.** The primary button is the pink accent with a plum label, 2px plum outline and
  a 4px hard shadow it sinks into when pressed. Reason: white on `#7C5CFA` is 4.40:1 and white on pink is 2.68:1,
  while plum on pink is 5.44:1. Purple (`#7C5CFA`) is the brand and focus colour, and `#532C9E` is the ink for purple
  text on light surfaces. This replaces "primary CTA is purple" in the first draft of the steering file.
- **U3 — Flat surfaces.** Cards are opaque white with a periwinkle border and a soft shadow. The glass tokens keep
  their names but are opaque. The three background blobs stay, in pale tints.
- **U4 — Chips.** One `.chip` class for every choice button (type, difficulty, weekdays, icons, intentions). The
  selected look is driven by `aria-pressed`, so the visual state is the state of record. 44px minimum target.
- **U5 — Phone nav.** A floating pill, 12px from the bottom and sides, 2px outline, hard shadow. The same five tabs
  with labels; the active tab is the pink accent. Tablet and desktop keep the rail and sidebar.
- **U6 — Home.** Stat cards sit two-across on phones (best streak on its own row). The coach card is blush. The
  greeting is a large heading. Habit rows are unchanged.
- **U7 — Habit form.** The four sections are numbered 01–04 (numerals are `aria-hidden`, accessible names unchanged).
- **U8 — Dark theme.** The sheets show light only, so dark is derived from the same palette (deep plum-black
  `#17111F`, lavender text `#F4F0FF`, same pink accent, lighter purple for ink and focus). Proposed, to be confirmed.
- **U9 — Danger.** Error text uses `--color-danger` (`#C4161C` light, `#FF8A80` dark). Tailwind `red-500` measured
  3.8:1 on white and is no longer used for text.

## Guards (tests)
- Token values, plus WCAG ratios for every text/surface pair in both themes, are computed from the real stylesheet.
- A source scan fails if a surface token (`muted`, `panel`, `line`, `glass-*`) is used as a text colour, or if
  `text-red-500` returns.
- Button pins: 2px outline, hard shadow, pill, press sinks, no `min-height` (so `h-10 w-10` icon buttons stay round).
- NavShell pins: floating pill classes, five labelled 48px tabs, active tab uses accent + on-accent.

## Verified in a real browser
390px, 360px and 320px: no page overflow and no clipped tab label on Home, Habits, Calendar, Insights, Settings and
Add habit. Tabs and FAB navigate; chips toggle; a habit saves through the new form; ticking still works. Light and dark.
