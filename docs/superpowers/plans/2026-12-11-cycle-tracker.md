# Cycle tracker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Opt-in, on-device period and mood tracker inside Calendar.
**Architecture:** Dexie v6 `cycleDays` table, pure `src/lib/cycle.ts`, repo functions in `src/lib/cycleRepo.ts`,
device flag in `src/lib/cycleSetting.ts`, UI in `CycleView`, `CycleDaySheet`, `CyclePanel`; Calendar adds a third switch option.
**Tech Stack:** Next.js 15, React 19, Dexie 4, Vitest + Testing Library, Tailwind 4.
**Spec:** `docs/superpowers/specs/2026-12-11-cycle-tracker-design.md`

## Global Constraints
- No raw hex in components; tokens only. 44px targets. State never colour-only. No white text on pink.
- Cycle data never reaches export, import, sync kinds, profile, AI, Home, Habits, Insights, badges, coach.
- No changes to existing behaviour; existing tests stay green unchanged except the new-feature additions.

## Review Focus
- Period spanning a month boundary or a single unlogged gap day → one period (cycle.test).
- Logging a period 10 days after another start → not a new cycle (cycle.test).
- Today after the predicted start → "late", no future shading (cycle.test, CycleView test).
- Switch turned off while the Cycle view is open → falls back to Month (CalendarScreen test).
- Reset clears the log; import keeps it; export omits it (cycleRepo.test).

### Task 1: Data and logic
Files: `src/lib/types.ts`, `src/lib/db.ts` (v6), `src/lib/cycle.ts` + test, `src/lib/cycleRepo.ts` + test, `src/lib/repo.ts` (reset clears).
Produces: `CycleDay`, `analyzeCycle(days, today)`, `cyclePatterns(days, today)`, `listCycleDays()`, `saveCycleDay()`, `undoCycleDay()`, `deleteCycleLog()`.

### Task 2: Switch and Settings panel
Files: `src/lib/cycleSetting.ts` + test, `src/components/CyclePanel.tsx` + test, `SettingsScreen.tsx`.
Produces: `useCycleEnabled(): boolean`, `setCycleEnabled(on)`.

### Task 3: Cycle view, day sheet, patterns, Calendar switch
Files: `src/components/CycleView.tsx`, `CycleDaySheet.tsx` + tests, `CalendarScreen.tsx` + test.

### Task 4: Gate and browser check
`npm run typecheck && npm run lint && npx vitest run`, build in the copy, browser script at 390/320px light and dark.
