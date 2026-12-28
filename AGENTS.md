# Habibit: agent instructions

Offline-first habit tracker. Next.js 15 (App Router), React 19, Tailwind 4, Dexie over IndexedDB. Sign-in (Auth.js) and AI suggestions (Gemini route) are optional.
Production: https://habibit-five.vercel.app (Vercel, deploys from `main`).

**Read first:** `docs/HANDOFF.md` (current state and open decisions), `PRODUCT.md` (who it serves, what must be preserved), `DESIGN.md` (the current design system), `README.md` (architecture and conventions).

## Commands

    npm install
    npm run dev          # http://localhost:3000
    npm run typecheck && npm run lint && npx vitest run && npm run build

Before saying a change is done: typecheck clean, lint with 0 warnings, all tests pass, and the build compiles. Write the test first. Check UI changes in a real browser (phone width, light and dark).

## Rules the owner has set

- **Refine, don't redesign.** Keep behaviour when restyling. Keep the five tabs and keep Insights and Calendar.
- **Ask before pushing, merging or deploying.** `main` deploys to production.
- **Never kill or restart the owner's dev server**, and never run `next build` inside the repo while it runs (they share `.next`). Build in a copy outside the repo.
- **Cycle data stays on the device.** It never goes into export, sync, the AI route, or any screen except Calendar → Cycle and Settings → Cycle tracking. Never call a day "safe"; fertile days are estimates, "not birth control".
- **Calm, never shaming.** No red for a missed day, a late period or a low mood.
- Colours come from CSS variables, never raw hex in a component. 44px touch targets. State is never shown by colour alone. Respect reduced motion.
- Components never read or write tables; `src/lib/repo.ts` and `cycleRepo.ts` do. Load long histories with `useEntriesRange`. Section labels use the `.eyebrow` class. `src/conventions.test.ts` enforces these.
- Do not change dependencies in bulk; one package per change, with the lockfile diff reviewed.

## Where things are

    src/app/         routes, layout, globals.css (all design tokens)
    src/components/  screens and UI parts, tests beside them
    src/lib/         logic and storage (pure functions take `today` as an argument)
    docs/superpowers/specs/   dated design specs: the reasons behind decisions
    docs/PERF.md     performance ledger (baseline, attempts, how to re-measure)
    .agents/rules/   ui-design.md: the UI rules (loaded when you touch UI files)
    .agents/skills/  67 agent skills (impeccable, emil-design-eng, better-*, ui-ux-pro-max, test-driven-development, and more)

## Skills worth reaching for

- Building or changing UI: `impeccable` (commands: critique, polish, layout, typeset, quieter, distill), `emil-design-eng`, `better-ui`, `better-accessibility`, `ui-ux-pro-max`.
- Process: `test-driven-development`, `incremental-implementation`, `code-review-and-quality`, `code-simplification`, `performance-optimization`, `brainstorming` and `writing-plans` for anything new.
- Impeccable's engine lives outside the repo in `~/.impeccable` (downloaded once, hash-checked). Its design hooks are not enabled. Run it as `.agents/skills/impeccable/scripts/impeccable <command>` from the project root.
