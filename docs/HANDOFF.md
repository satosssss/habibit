# Handoff

Written when the project moved from Kiro to Antigravity (2026-12-28). It is the memory of the conversation that built everything below. Read it with `AGENTS.md`, `PRODUCT.md` and `DESIGN.md`.

## State of the code

- `main` is at `26b3d76`, live on https://habibit-five.vercel.app. Pull requests #6 to #11 are merged.
- Shipped: offline foundation (service worker, sync-ready data model), optional sign-in, UI refresh (white, purple and pink), one-action habit rows with an Undo pill, the Habits screen with archive, Weekly overview, the date strip with progress outlines, the opt-in cycle tracker (predictions, dashed forecast circles, Log a period form, first-time tutorial and Help), a performance pass (a tap re-reads only today), `next` 15.5.31, a rewritten README and convention guard tests.
- Local branch `chore/add-design-skills` is **not pushed**. It holds: the skills (35 added), the Impeccable skill, `PRODUCT.md`, `DESIGN.md`, `.impeccable/design.json`, and the move to the Antigravity layout (`.agents/skills`, `.agents/rules`, `AGENTS.md`, this file). Push and merge it when the owner agrees.
- Last full gate (on `main`): typecheck clean, lint 0 warnings, 1434 tests, production build compiles.

## Decisions waiting for the owner

1. **Home critique (Impeccable, 28/40, 25 findings: 1 P1, 9 P2, 15 P3).** Four questions are unanswered:
   - direction first: declutter Home, make it soft, or both (recommended: both, decluttering first);
   - how far "soft" goes: every pill button, or everything except the primary button;
   - how much to take on: the top 5, the P1 and P2 findings (10), or all 25;
   - the 40px header icon buttons: grow to 44px (the rule) or change the rule to 40px.
   Top five findings: the habit list starts about 1000px down under stats, coach and promo cards (F1); hard outlines and 4px shadows against the "soft" direction (F17, F22); 10px weekday labels in the date strip, below the 11px floor (F21); categories sorted alphabetically so Evening comes before Morning (F19, a one-line sort fix in `HomeScreen.tsx`); three pink primary buttons competing, with Add habit twice (F7, F18, F10). The full table is in `.impeccable/critique/` (git-ignored, local to this machine).
2. **Three questions in `PRODUCT.md`:** is Habibit personal or public; do the four cat mascots stay central (no art files exist, do not draw them); what is the voice of the habit side.
3. **Dark theme palette** is derived by the agent and not confirmed.
4. **Cycle log backup.** It is device-only and not in Export JSON, so clearing browser data erases it. An optional separate "Export cycle log" was proposed.
5. **Next 16.** `npm audit` still reports the PostCSS copy bundled in Next 15 and one moderate Next item; both are fixed only in Next 16, a major upgrade.

## Not started

- **Cloud sync.** The plan is Supabase's free tier, with Auth.js identity and server-side access keyed by the Google `sub`, a generic `records` table and last-write-wins. No spec exists yet. The cycle log must stay out of sync.
- Habit detail page and notes, a reminder builder, mascot art, Safari and iOS testing.

## Working agreements

- Tests first, then the change, then a real-browser check. Small commits. One dependency per change.
- Mutation-check new logic: break it on purpose and confirm a test fails.
- Specs live in `docs/superpowers/specs/` with a date. Update them when behaviour changes.
- Measure before optimising; log every attempt in `docs/PERF.md`.
- The owner wants to be told once, plainly, when something is done, with what was and was not verified.

## Practical notes

- **Browser checks.** A harness of Chrome-driven scripts exists on the owner's machine at `~/.cache/habibit-e2e/` (outside the repo, not committed). It builds a copy of the app at `~/.cache/habibit-build`, runs `next start` on a spare port and drives headless Chrome over the DevTools protocol. Chrome there exits about 30 seconds after launch, so each script restarts it. `perf.mjs` seeds 12 habits and measures load and tap latency. If the harness is gone, rebuild the habit with any headless browser at 390, 360 and 320px wide.
- **Stale servers.** A leftover `next start` from an earlier run can hold a port and serve old chunks (symptom: `ChunkLoadError`). Kill by port, never by name, and never port 3000.
- **Date-dependent test scripts.** The Habits/Weekly browser script assumes a mid-week date and fails on Mondays; the app is fine.
- **Skills.** 67 live in `.agents/skills`, installed from emilkowalski/skills, jakubkrehel/skills, ui-ux-pro-max, addyosmani/agent-skills, obra/superpowers and Leonxlnx/taste-skill, and recorded in `skills-lock.json`. Impeccable was copied from its repo at commit `4216d6b`. `write-swift` is irrelevant to a web app. `design-taste-frontend` is large (28 KB) and `upskill` reads past agent sessions when invoked; both were flagged by the scanner and read by hand.
- **Where it was built.** The previous agent was Kiro; its leftover folder `.kiro/` was removed in the migration. Nothing else depended on it.
