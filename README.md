# Habibit

An offline-first habit tracker. Your habits and history live in your browser (IndexedDB via Dexie), so it is fast,
private and works with no connection. Signing in is optional, there is no analytics, and nothing syncs between devices yet.

Production: **https://habibit-five.vercel.app**

## Read this first: where your data lives

Everything is stored **in this browser, on this device**. Clearing site data, using a private window, or opening the app in a
different browser means starting from an empty app. Until cloud sync exists (planned, not built), **Settings → Data → Export JSON**
is your backup. Export it whenever the data starts to matter.

The optional **cycle log** is even more private: it is stored on the device only and is **not** part of Export JSON.
**Settings → Cycle tracking → Delete cycle log** removes it.

## What it does

- **Home**: check habits off for today. One action per row: a check, a `+1` for counts, or Play for timers. Ticking, counting, archiving and logging a period offer Undo.
- **Habits**: search, filter, edit, reorder and archive (archiving is a pause period, so history is never rewritten), with streaks and totals.
- **Calendar**: **Month** (per-day markers), **Week** (a weekly grid of every habit) and, if switched on, **Cycle**.
- **Insights**: streaks, a year heatmap, per-intention breakdowns and trend charts.
- **Challenges**, **Coach** and **Badges**: time-boxed challenges, gentle nudges from your own rhythm, and milestones.
- **Cycle tracker** (opt-in, off by default): log periods, mood and feelings, see predictions that adjust to your own cycles,
  with a first-time tutorial and a Help button. Turn it on in Settings → Cycle tracking. Its design is in
  `docs/superpowers/specs/2026-12-11-cycle-tracker-design.md`.
- **Offline**: a service worker (`public/sw.js`) caches every screen, so the app opens and records changes without a connection.
- **Optional sign-in and AI suggestions**: Google sign-in (Auth.js) and habit ideas from a server route (`/api/recommend`, Gemini).
  Both are optional. Anonymous visitors can use the AI route with rate limits. See `.env.example`.

## Run it

    npm install
    npm run dev          # http://localhost:3000
    npm test             # Vitest: unit and component tests
    npm run typecheck    # tsc --noEmit
    npm run lint
    npm run build        # production build

Use Node 22 (what CI and Vercel run). The app works with **no environment variables**. Copy `.env.example` to `.env.local`
only to try sign-in (`AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`) or AI suggestions (`GEMINI_API_KEY`).

## Quality gate and deploys

CI (`.github/workflows/ci.yml`) runs `typecheck`, `lint`, `test` and `build` on every pull request and every push to `main`.
Vercel deploys production from `main` and builds a preview for each pull request. Merge only when CI is green.

Performance is measured, not guessed: `docs/PERF.md` holds the baseline, every attempt (kept or reverted) and how to re-measure.

## How the code is organised

    src/app/         routes (Next.js App Router), layout, globals.css, fonts, the Auth.js and AI route handlers
    src/components/  screens and UI parts, one component per file, tests next to them
    src/lib/         logic and storage, tests next to them
    src/test/        Vitest setup and test-only helpers
    public/          service worker, offline page, icons
    docs/            specs and plans (docs/superpowers), the performance ledger (docs/PERF.md)
    .agents/         agent skills (skills/) and the UI design rules (rules/ui-design.md), read by Antigravity and other agents

**Data flow.** Components never read or write tables directly (the nav shell only opens the database). `src/lib/repo.ts` (and `cycleRepo.ts` for the cycle log) is the only write
path. Screens read through `useLiveQuery`, and `useEntriesRange` for long histories, so the UI updates itself after every write.
Streaks, rates and predictions are pure functions in `src/lib` (`stats.ts`, `streaks.ts`, `cycle.ts`) that take `today` as an
argument, which is why they are easy to test.

**Conventions.** Lowercase directories, `PascalCase.tsx` components, `camelCase.ts` modules, and tests beside the code
(`*.test.ts(x)`). Colours come from the CSS variables in `globals.css`, never raw hex in a component. UI changes follow
`.agents/rules/ui-design.md` (palette, contrast rules, state never by colour alone). Section labels use the shared `.eyebrow`
class, long histories load through `useEntriesRange`, and `src/conventions.test.ts` fails if any of these drift.

**How work ships.** Each change gets a dated spec in `docs/superpowers/specs/` (the decisions), tests first, then the code,
then a check in a real browser. The specs are the place to learn why something works the way it does.

## Known limits

- No sync between devices yet. The plan is Supabase's free tier, with a spec still to be written; the cycle log is excluded by design.
- `npm audit` still reports findings in the PostCSS copy bundled inside Next 15 and one moderate Next item. Both are fixed
  only in Next 16, a major upgrade that is its own task.
- Safari and iOS have not been tested.

## Credits

The UX is inspired by **Grit** and the button and navigation shapes by **Habitz**. This is a personal project, not affiliated
with or endorsed by either.
