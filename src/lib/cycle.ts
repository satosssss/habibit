import { addDays, fromKey, isValidDateKey } from './dates';

/**
 * Cycle tracker logic (spec 2026-12-11-cycle-tracker-design.md). Pure: every
 * function takes `today`, so nothing here reads the clock or the database.
 * Fertile and lower-fertility days are estimates, never contraception advice.
 */

export const FLOWS = ['spotting', 'light', 'medium', 'heavy'] as const;
export type Flow = (typeof FLOWS)[number];
export const FLOW_LABELS: Record<Flow, string> = {
  spotting: 'Spotting', light: 'Light', medium: 'Medium', heavy: 'Heavy',
};

/** 1 Rough … 5 Great. */
export const MOODS = [
  { value: 5, label: 'Great' },
  { value: 4, label: 'Good' },
  { value: 3, label: 'Okay' },
  { value: 2, label: 'Low' },
  { value: 1, label: 'Rough' },
] as const;
export const moodLabel = (value: number): string =>
  MOODS.find((m) => m.value === value)?.label ?? '';

export const FEELINGS = [
  'cramps', 'headache', 'tired', 'bloated', 'cravings',
  'irritable', 'anxious', 'sad', 'calm', 'energetic',
] as const;
export type Feeling = (typeof FEELINGS)[number];
export const FEELING_LABELS: Record<Feeling, string> = {
  cramps: 'Cramps', headache: 'Headache', tired: 'Tired', bloated: 'Bloated', cravings: 'Cravings',
  irritable: 'Irritable', anxious: 'Anxious', sad: 'Sad', calm: 'Calm', energetic: 'Energetic',
};

export interface CycleDay {
  date: string;            // YYYY-MM-DD, primary key
  flow?: Flow;
  mood?: number;           // 1..5
  tags?: string[];         // subset of FEELINGS
  updatedAt: number;       // epoch ms, set by the repo on every write
}

export type Phase = 'period' | 'follicular' | 'fertile' | 'luteal' | 'premenstrual';
export type MarkKind = 'period' | 'predicted' | 'fertile' | 'ovulation' | 'lower';
export interface DayMark { kind: MarkKind; phase: Phase }

export const PHASE_LABELS: Record<Phase, string> = {
  period: 'Period',
  follicular: 'After your period',
  fertile: 'Fertile window (estimate)',
  luteal: 'After ovulation',
  premenstrual: 'Before your period',
};

export const PHASE_NOTES: Record<Phase, string> = {
  period: 'Energy can dip and cramps are common. Rest counts.',
  follicular: 'Many people notice energy and mood lifting in the days after a period.',
  fertile: 'Some people feel more social or confident around ovulation.',
  luteal: 'Mood is often steady here. Energy may start to ease.',
  premenstrual: "Irritability, low mood, bloating or cravings are common in the days before a period. It's hormones, not you.",
};

export const DEFAULT_CYCLE = 28;
export const DEFAULT_PERIOD = 5;
const MIN_CYCLE = 15;
const MAX_CYCLE = 60;
const SAMPLES = 6;
const LUTEAL = 14;          // ovulation is this many days before the next start
const FERTILE_BEFORE = 5;   // fertile window: 5 days before ovulation, plus the day itself
const PREMENSTRUAL = 5;
const PREDICTED_CYCLES = 3;
const MAX_PERIOD = 10;

/** Whole calendar days from `a` to `b` (negative when b is earlier). DST-safe. */
export function daysBetween(a: string, b: string): number {
  return Math.round((fromKey(b).getTime() - fromKey(a).getTime()) / 86_400_000);
}

export const isPeriodFlow = (flow: unknown): boolean =>
  flow === 'light' || flow === 'medium' || flow === 'heavy';

export interface Run { start: string; end: string }

/** How a period compared with the forecast made before it (positive days = it came later). */
export interface Shift { forecast: string; actual: string; days: number }
/** `pending`: expected now and not here yet. `passed`: it was expected here and did not happen. */
export type Expected = 'pending' | 'passed';

export interface CycleAnalysis {
  /** One entry per cycle: the start and end of the period that began it. */
  periods: Run[];
  usualCycle: number;
  usualPeriod: number;
  /** How many real cycle lengths went into `usualCycle` (0 = the 28-day default). */
  cycleSamples: number;
  irregular: boolean;
  lastStart: string | null;
  nextStart: string | null;
  /** Days past `nextStart` with no new period logged; 0 when not late. */
  lateBy: number;
  today: { cycleDay: number; phase: Phase | null } | null;
  marks: Map<string, DayMark>;
  /** Dashed-circle overlay, separate from `marks` so phases stay accurate. */
  expected: Map<string, Expected>;
  /** One per logged cycle with a valid length, oldest first (the first period has no forecast). */
  shifts: Shift[];
  lastShift: Shift | null;
  /** More than 60 days since the last logged period: predictions pause. */
  stale: boolean;
}

const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

interface Cycle { start: string; end: string; runs: Run[] }

/**
 * The usual cycle and period length from these cycles alone. `ongoing` means
 * the last cycle's period may still be going, so its length is not final.
 */
function usualsOf(cycles: Cycle[], ongoing: boolean): { cycle: number; period: number; samples: number; valid: number[] } {
  const lengths = cycles.slice(1).map((c, i) => daysBetween(cycles[i].start, c.start));
  const valid = lengths.filter((n) => n >= MIN_CYCLE && n <= MAX_CYCLE).slice(-SAMPLES);
  const finished = (ongoing ? cycles.slice(0, -1) : cycles).slice(-SAMPLES);
  return {
    cycle: valid.length ? Math.round(mean(valid)) : DEFAULT_CYCLE,
    period: finished.length
      ? Math.min(MAX_PERIOD, Math.max(1, Math.round(mean(finished.map((c) => daysBetween(c.start, c.end) + 1)))))
      : DEFAULT_PERIOD,
    samples: valid.length,
    valid,
  };
}

/** Consecutive period days, allowing one unlogged day inside a period. */
export function periodRuns(days: CycleDay[]): Run[] {
  const dates = [...new Set(days.filter((d) => isValidDateKey(d.date) && isPeriodFlow(d.flow)).map((d) => d.date))].sort();
  const runs: Run[] = [];
  for (const date of dates) {
    const last = runs[runs.length - 1];
    if (last && daysBetween(last.end, date) <= 2) last.end = date;
    else runs.push({ start: date, end: date });
  }
  return runs;
}

/** Phase of `day` inside a cycle that ends the day before `next`, ignoring period days. */
function phaseIn(day: string, next: string): { kind: MarkKind; phase: Phase } {
  const ovulation = addDays(next, -LUTEAL);
  const fertileFrom = addDays(ovulation, -FERTILE_BEFORE);
  if (day >= fertileFrom && day <= ovulation) {
    return { kind: day === ovulation ? 'ovulation' : 'fertile', phase: 'fertile' };
  }
  if (day < fertileFrom) return { kind: 'lower', phase: 'follicular' };
  if (daysBetween(day, next) <= PREMENSTRUAL) return { kind: 'lower', phase: 'premenstrual' };
  return { kind: 'lower', phase: 'luteal' };
}

export function analyzeCycle(days: CycleDay[], today: string): CycleAnalysis {
  const runs = periodRuns(days);
  const marks = new Map<string, DayMark>();
  const expected = new Map<string, Expected>();
  const empty: CycleAnalysis = {
    periods: [], usualCycle: DEFAULT_CYCLE, usualPeriod: DEFAULT_PERIOD, cycleSamples: 0,
    irregular: false, lastStart: null, nextStart: null, lateBy: 0, today: null, marks,
    expected, shifts: [], lastShift: null, stale: false,
  };
  if (runs.length === 0) return empty;

  // A run that starts too soon after the cycle's start is part of that cycle
  // (mid-cycle bleeding), not a new cycle.
  const cycles: Cycle[] = [];
  for (const run of runs) {
    const current = cycles[cycles.length - 1];
    if (current && daysBetween(current.start, run.start) < MIN_CYCLE) current.runs.push(run);
    else cycles.push({ start: run.start, end: run.end, runs: [run] });
  }

  const last = cycles[cycles.length - 1];
  const ongoing = daysBetween(last.end, today) <= 1;
  const usual = usualsOf(cycles, ongoing);
  const { cycle: usualCycle, period: usualPeriod, valid } = usual;
  const irregular = valid.length >= 3 && Math.max(...valid) - Math.min(...valid) > 7;

  const nextStart = addDays(last.start, usualCycle);
  const lateBy = Math.max(0, daysBetween(nextStart, today));

  const shade = (from: string, next: string) => {
    for (let d = from; d < next; d = addDays(d, 1)) {
      if (!marks.has(d)) marks.set(d, phaseIn(d, next));
    }
  };

  // 1. Logged period days (each run from start to end) always win.
  for (const cycle of cycles) {
    for (const run of cycle.runs) {
      for (let d = run.start; d <= run.end; d = addDays(d, 1)) marks.set(d, { kind: 'period', phase: 'period' });
    }
  }
  // 2. Past cycles, shaded from their actual next start; logging gaps stay blank.
  cycles.slice(1).forEach((c, i) => {
    const length = daysBetween(cycles[i].start, c.start);
    if (length >= MIN_CYCLE && length <= MAX_CYCLE) shade(cycles[i].start, c.start);
  });
  // 3. The current cycle and three predicted ones, unless the period is late.
  if (lateBy === 0) {
    if (ongoing) {
      const expectedEnd = addDays(last.start, usualPeriod - 1);
      for (let d = addDays(today, 1); d <= expectedEnd && d < nextStart; d = addDays(d, 1)) {
        if (!marks.has(d)) marks.set(d, { kind: 'predicted', phase: 'period' });
      }
    }
    const starts = Array.from({ length: PREDICTED_CYCLES }, (_, k) => addDays(nextStart, k * usualCycle));
    for (const start of starts) {
      for (let i = 0; i < usualPeriod; i++) {
        const d = addDays(start, i);
        if (!marks.has(d)) marks.set(d, { kind: 'predicted', phase: 'period' });
      }
    }
    shade(last.start, nextStart);
    starts.slice(1).forEach((s, k) => shade(starts[k], s));
  }

  // Forecast replay: what would the app have predicted just before each logged period?
  const shifts: Shift[] = [];
  for (let i = 1; i < cycles.length; i++) {
    const length = daysBetween(cycles[i - 1].start, cycles[i].start);
    if (length < MIN_CYCLE || length > MAX_CYCLE) continue;       // a logging gap is not a shift
    const before = usualsOf(cycles.slice(0, i), false);
    const forecast = addDays(cycles[i - 1].start, before.cycle);
    shifts.push({ forecast, actual: cycles[i].start, days: daysBetween(forecast, cycles[i].start) });
    for (let k = 0; k < before.period; k++) {
      const day = addDays(forecast, k);
      if (day > today || marks.get(day)?.kind === 'period') continue;
      expected.set(day, 'passed');
    }
  }
  const stale = daysBetween(last.start, today) > MAX_CYCLE;
  if (lateBy > 0 && !stale) {
    for (let k = 0; k < usualPeriod; k++) {
      const day = addDays(nextStart, k);
      if (day > today) break;
      if (marks.get(day)?.kind !== 'period') expected.set(day, 'pending');
    }
  }

  const cycleDay = daysBetween(last.start, today) + 1;
  return {
    periods: cycles.map(({ start, end }) => ({ start, end })),
    usualCycle,
    usualPeriod,
    cycleSamples: usual.samples,
    irregular,
    lastStart: last.start,
    nextStart,
    lateBy,
    today: cycleDay >= 1 ? { cycleDay, phase: lateBy > 0 ? null : marks.get(today)?.phase ?? null } : null,
    marks,
    expected,
    shifts,
    lastShift: shifts.length ? shifts[shifts.length - 1] : null,
    stale,
  };
}

export interface PhasePattern {
  phase: Phase;
  count: number;           // days with a mood log
  mood: number;            // rounded mean, 1..5
  tags: { tag: string; count: number }[];
  days: string[];
}
export interface CyclePatterns {
  ready: boolean;
  cyclesWithMood: number;
  phases: PhasePattern[];
  lowest: Phase | null;
}

const PHASE_ORDER: Phase[] = ['period', 'follicular', 'fertile', 'luteal', 'premenstrual'];
export const PATTERN_CYCLES = 3;

/**
 * Her own patterns, from complete cycles only (a cycle with a real next start
 * and a valid length). The current cycle never counts.
 */
export function cyclePatterns(days: CycleDay[], today: string): CyclePatterns {
  const analysis = analyzeCycle(days, today);
  const starts = analysis.periods.map((p) => p.start);
  const complete: [string, string][] = [];
  for (let i = 1; i < starts.length; i++) {
    const length = daysBetween(starts[i - 1], starts[i]);
    if (length >= MIN_CYCLE && length <= MAX_CYCLE) complete.push([starts[i - 1], starts[i]]);
  }
  const byPhase = new Map<Phase, CycleDay[]>();
  let cyclesWithMood = 0;
  for (const [from, to] of complete) {
    const logged = days.filter((d) => d.date >= from && d.date < to && typeof d.mood === 'number' && d.mood >= 1 && d.mood <= 5);
    if (logged.length) cyclesWithMood++;
    for (const d of logged) {
      const phase = analysis.marks.get(d.date)?.phase;
      if (!phase) continue;
      byPhase.set(phase, [...(byPhase.get(phase) ?? []), d]);
    }
  }
  if (cyclesWithMood < PATTERN_CYCLES) return { ready: false, cyclesWithMood, phases: [], lowest: null };

  const phases: PhasePattern[] = [];
  for (const phase of PHASE_ORDER) {
    const logged = byPhase.get(phase) ?? [];
    if (logged.length < 3) continue;
    const counts = new Map<string, number>();
    for (const d of logged) for (const tag of new Set(d.tags ?? [])) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    const tags = [...counts.entries()]
      .filter(([, n]) => n >= 2 && n / logged.length >= 0.4)
      .sort((a, b) => b[1] - a[1] || FEELINGS.indexOf(a[0] as Feeling) - FEELINGS.indexOf(b[0] as Feeling))
      .map(([tag, count]) => ({ tag, count }));
    phases.push({
      phase,
      count: logged.length,
      mood: Math.round(mean(logged.map((d) => d.mood as number))),
      tags,
      days: logged.map((d) => d.date).sort(),
    });
  }
  const all = [...byPhase.values()].flat().map((d) => d.mood as number);
  const overall = all.length ? mean(all) : 0;
  let lowest: Phase | null = null;
  let lowestMean = Infinity;
  for (const p of phases) {
    const m = mean((byPhase.get(p.phase) ?? []).map((d) => d.mood as number));
    if (m < lowestMean) { lowestMean = m; lowest = p.phase; }
  }
  if (lowest && overall - lowestMean < 0.75) lowest = null;
  return { ready: true, cyclesWithMood, phases, lowest };
}

export type Closeness = { kind: 'joined'; start: string } | { kind: 'close'; start: string; apart: number };

/**
 * Warns about a period about to be added: `joined` when its days touch an
 * existing period (they become one period), `close` when it starts under 15
 * days from another start (the two count as one cycle). Null when neither.
 */
export function closeTo(runs: Run[], start: string, days: number): Closeness | null {
  const end = addDays(start, Math.max(1, days) - 1);
  const joined = runs.find((r) => daysBetween(end, r.start) <= 2 && daysBetween(r.end, start) <= 2);
  if (joined) return { kind: 'joined', start: joined.start };
  let nearest: Closeness | null = null;
  for (const r of runs) {
    const apart = Math.abs(daysBetween(r.start, start));
    if (apart < MIN_CYCLE && (!nearest || nearest.kind !== 'close' || apart < nearest.apart)) {
      nearest = { kind: 'close', start: r.start, apart };
    }
  }
  return nearest;
}
