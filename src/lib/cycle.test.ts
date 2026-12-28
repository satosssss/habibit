import { describe, expect, it } from 'vitest';
import { addDays } from './dates';
import { analyzeCycle, closeTo, cyclePatterns, daysBetween, type CycleDay } from './cycle';

/** `n` period days starting at `start`, with the given flow. */
const period = (start: string, n = 5, flow: CycleDay['flow'] = 'medium'): CycleDay[] =>
  Array.from({ length: n }, (_, i) => ({ date: addDays(start, i), flow, updatedAt: 1 }));

describe('daysBetween', () => {
  it('counts calendar days, across months and DST changes', () => {
    expect(daysBetween('2026-01-01', '2026-01-29')).toBe(28);
    expect(daysBetween('2026-03-01', '2026-04-01')).toBe(31);
    expect(daysBetween('2026-10-20', '2026-11-05')).toBe(16);
    expect(daysBetween('2026-02-01', '2026-01-01')).toBe(-31);
  });
});

describe('analyzeCycle: nothing logged', () => {
  it('has no cycle and no marks', () => {
    const a = analyzeCycle([], '2026-12-11');
    expect(a.lastStart).toBeNull();
    expect(a.nextStart).toBeNull();
    expect(a.today).toBeNull();
    expect(a.marks.size).toBe(0);
  });

  it('ignores mood-only days, spotting and malformed dates', () => {
    const a = analyzeCycle([
      { date: '2026-12-01', mood: 4, updatedAt: 1 },
      { date: '2026-12-02', flow: 'spotting', updatedAt: 1 },
      { date: 'not-a-date', flow: 'heavy', updatedAt: 1 },
    ], '2026-12-11');
    expect(a.lastStart).toBeNull();
    expect(a.marks.size).toBe(0);
  });
});

describe('analyzeCycle: one period', () => {
  const today = '2026-12-11';
  const a = analyzeCycle(period('2026-12-01'), today);

  it('assumes a typical 28-day cycle and a 5-day period', () => {
    expect(a.usualCycle).toBe(28);
    expect(a.usualPeriod).toBe(5);
    expect(a.cycleSamples).toBe(0);
    expect(a.lastStart).toBe('2026-12-01');
    expect(a.nextStart).toBe('2026-12-29');
    expect(a.lateBy).toBe(0);
  });

  it('knows the cycle day and phase today', () => {
    expect(a.today).toEqual({ cycleDay: 11, phase: 'fertile' });
  });

  it('marks ovulation 14 days before the next start and a 6-day fertile window ending on it', () => {
    expect(a.marks.get('2026-12-15')).toEqual({ kind: 'ovulation', phase: 'fertile' });
    expect(a.marks.get('2026-12-10')).toEqual({ kind: 'fertile', phase: 'fertile' });
    expect(a.marks.get('2026-12-09')).toEqual({ kind: 'lower', phase: 'follicular' });
    expect(a.marks.get('2026-12-16')).toEqual({ kind: 'lower', phase: 'luteal' });
  });

  it('marks the 5 premenstrual days as lower-fertility', () => {
    expect(a.marks.get('2026-12-24')).toEqual({ kind: 'lower', phase: 'premenstrual' });
    expect(a.marks.get('2026-12-28')).toEqual({ kind: 'lower', phase: 'premenstrual' });
    expect(a.marks.get('2026-12-23')).toEqual({ kind: 'lower', phase: 'luteal' });
  });

  it('marks logged period days as period and predicts the next three periods', () => {
    expect(a.marks.get('2026-12-01')).toEqual({ kind: 'period', phase: 'period' });
    expect(a.marks.get('2026-12-05')).toEqual({ kind: 'period', phase: 'period' });
    for (const start of ['2026-12-29', '2027-01-26', '2027-02-23']) {
      expect(a.marks.get(start)).toEqual({ kind: 'predicted', phase: 'period' });
      expect(a.marks.get(addDays(start, 4))).toEqual({ kind: 'predicted', phase: 'period' });
      expect(a.marks.get(addDays(start, 5))?.kind).not.toBe('predicted');
    }
    // nothing is shaded after the third predicted period
    expect(a.marks.get(addDays('2027-02-23', 5))).toBeUndefined();
  });

  it('never marks a day before the first logged start', () => {
    expect(a.marks.get('2026-11-30')).toBeUndefined();
  });
});

describe('analyzeCycle: grouping period days', () => {
  it('treats one unlogged day inside a period as the same period', () => {
    const days = [...period('2026-11-01', 2), ...period('2026-11-04', 2)];
    const a = analyzeCycle(days, '2026-11-10');
    expect(a.periods).toEqual([{ start: '2026-11-01', end: '2026-11-05' }]);
    expect(a.usualPeriod).toBe(5);
  });

  it('splits on a two-day gap but folds a start within 15 days into the same cycle', () => {
    const days = [...period('2026-11-01', 3), ...period('2026-11-06', 2)];
    const a = analyzeCycle(days, '2026-11-20');
    expect(a.periods.map((p) => p.start)).toEqual(['2026-11-01']);
    expect(a.lastStart).toBe('2026-11-01');
    expect(a.marks.get('2026-11-06')).toEqual({ kind: 'period', phase: 'period' });
    expect(a.marks.get('2026-11-07')).toEqual({ kind: 'period', phase: 'period' });
  });

  it('keeps a period that crosses a month boundary as one period', () => {
    const a = analyzeCycle(period('2026-10-29', 6), '2026-11-10');
    expect(a.periods).toEqual([{ start: '2026-10-29', end: '2026-11-03' }]);
  });

  it('caps the usual period at 10 days', () => {
    const a = analyzeCycle(period('2026-11-01', 14), '2026-11-20');
    expect(a.usualPeriod).toBe(10);
  });
});

describe('analyzeCycle: several cycles', () => {
  // starts 30 days apart: Aug 1, Aug 31, Sep 30, Oct 30, Nov 29
  const starts = ['2026-08-01', '2026-08-31', '2026-09-30', '2026-10-30', '2026-11-29'];
  const days = starts.flatMap((s) => period(s, 4));
  const a = analyzeCycle(days, '2026-12-05');

  it('averages real cycle and period lengths', () => {
    expect(a.usualCycle).toBe(30);
    expect(a.usualPeriod).toBe(4);
    expect(a.cycleSamples).toBe(4);
    expect(a.irregular).toBe(false);
    expect(a.nextStart).toBe('2026-12-29');
    expect(a.today).toEqual({ cycleDay: 7, phase: 'follicular' });
  });

  it('shades past cycles from their actual next start', () => {
    // cycle Aug 31 → Sep 30: ovulation Sep 16
    expect(a.marks.get('2026-09-16')).toEqual({ kind: 'ovulation', phase: 'fertile' });
    expect(a.marks.get('2026-09-29')).toEqual({ kind: 'lower', phase: 'premenstrual' });
  });

  it('uses only the last six valid cycle lengths', () => {
    const many = ['2026-01-01', '2026-01-21', '2026-02-10', // two 20-day cycles, then six 30-day ones
      '2026-03-12', '2026-04-11', '2026-05-11', '2026-06-10', '2026-07-10', '2026-08-09'];
    const b = analyzeCycle(many.flatMap((s) => period(s, 3)), '2026-08-15');
    expect(b.usualCycle).toBe(30);
  });

  it('flags cycles that vary by more than a week', () => {
    const uneven = ['2026-06-01', '2026-06-23', '2026-07-30', '2026-08-25']; // 22, 37, 26
    const b = analyzeCycle(uneven.flatMap((s) => period(s, 3)), '2026-08-30');
    expect(b.irregular).toBe(true);
  });

  it('excludes a logging gap from averages and leaves it unshaded', () => {
    const gap = [...period('2026-03-01', 3), ...period('2026-07-01', 3), ...period('2026-07-29', 3)];
    const b = analyzeCycle(gap, '2026-08-05');
    expect(b.cycleSamples).toBe(1);
    expect(b.usualCycle).toBe(28);
    expect(b.marks.get('2026-04-15')).toBeUndefined();
    expect(b.marks.get('2026-03-01')).toEqual({ kind: 'period', phase: 'period' });
  });
});

describe('analyzeCycle: today relative to the next period', () => {
  it('reports expected today without lateness', () => {
    const a = analyzeCycle(period('2026-11-13'), '2026-12-11');
    expect(a.nextStart).toBe('2026-12-11');
    expect(a.lateBy).toBe(0);
  });

  it('reports a late period and predicts nothing ahead', () => {
    const a = analyzeCycle(period('2026-11-01'), '2026-12-03');
    expect(a.nextStart).toBe('2026-11-29');
    expect(a.lateBy).toBe(4);
    expect(a.today).toEqual({ cycleDay: 33, phase: null });
    expect([...a.marks.values()].some((m) => m.kind === 'predicted')).toBe(false);
    expect([...a.marks.keys()].every((d) => d < '2026-11-06')).toBe(true);
  });

  it('continues an ongoing period as predicted days after today', () => {
    const a = analyzeCycle(period('2026-12-10', 2), '2026-12-11');
    expect(a.marks.get('2026-12-11')).toEqual({ kind: 'period', phase: 'period' });
    expect(a.marks.get('2026-12-12')).toEqual({ kind: 'predicted', phase: 'period' });
    expect(a.marks.get('2026-12-14')).toEqual({ kind: 'predicted', phase: 'period' });
    expect(a.marks.get('2026-12-15')?.kind).toBe('lower');
  });

  it('does not continue a period that already ended', () => {
    const a = analyzeCycle(period('2026-12-05', 2), '2026-12-11');
    expect(a.marks.get('2026-12-08')?.kind).toBe('lower');
  });

  it('lets a period win over a fertile day in a short cycle', () => {
    // a 16-day cycle: fertile window would start before the period ends
    const days = [...period('2026-10-01', 4), ...period('2026-10-17', 4)];
    const a = analyzeCycle(days, '2026-10-20');
    // ovulation would be Oct 3, inside the period: the period wins
    expect(a.marks.get('2026-10-03')).toEqual({ kind: 'period', phase: 'period' });
    expect(a.marks.get('2026-10-05')).toEqual({ kind: 'lower', phase: 'luteal' });
    expect(a.marks.get('2026-09-30')).toBeUndefined();   // the window never reaches before the cycle
  });
});

describe('cyclePatterns', () => {
  const starts = ['2026-06-01', '2026-06-29', '2026-07-27', '2026-08-24', '2026-09-21'];
  const base = starts.flatMap((s) => period(s, 4));
  /** a mood (and feelings) on day `offset` before each of the first four next starts */
  const before = (offset: number, mood: number, tags: string[] = []) =>
    starts.slice(1).map((s) => ({ date: addDays(s, -offset), mood, tags, updatedAt: 1 }));
  const after = (offset: number, mood: number) =>
    starts.slice(0, 4).map((s) => ({ date: addDays(s, offset), mood, updatedAt: 1 }));

  it('waits for three full cycles with mood logs', () => {
    const p = cyclePatterns([...base.slice(0, 8), ...before(2, 2).slice(0, 1)], '2026-07-30');
    expect(p.ready).toBe(false);
    expect(p.cyclesWithMood).toBe(1);
  });

  it('never counts the current, unfinished cycle', () => {
    const current = [{ date: '2026-09-25', mood: 1, updatedAt: 1 }];
    const p = cyclePatterns([...base, ...before(2, 2), ...current], '2026-10-01');
    expect(p.phases.every((x) => x.days.every((d) => d < '2026-09-21'))).toBe(true);
  });

  it('summarises each phase with at least three mood logs, and calls out the low one', () => {
    const days = [
      ...base,
      ...before(2, 2, ['irritable', 'cravings']),
      ...before(3, 2, ['irritable']),
      ...after(6, 5),
      ...after(7, 4),
    ];
    const p = cyclePatterns(days, '2026-10-01');
    expect(p.ready).toBe(true);
    expect(p.cyclesWithMood).toBe(4);
    const pms = p.phases.find((x) => x.phase === 'premenstrual')!;
    expect(pms.count).toBe(8);
    expect(pms.mood).toBe(2);
    expect(pms.tags).toEqual([{ tag: 'irritable', count: 8 }, { tag: 'cravings', count: 4 }]);
    const fol = p.phases.find((x) => x.phase === 'follicular')!;
    expect(fol.mood).toBe(5);  // mean 4.5 rounds to 5
    expect(p.lowest).toBe('premenstrual');
  });

  it('leaves out phases with fewer than three logs and feelings below 40%', () => {
    const days = [
      ...base,
      ...before(2, 3, ['tired']),
      ...before(3, 3),
      ...before(4, 3),
      { date: '2026-06-10', mood: 4, tags: ['calm'], updatedAt: 1 },
    ];
    const p = cyclePatterns(days, '2026-10-01');
    expect(p.phases.map((x) => x.phase)).toEqual(['premenstrual']);
    expect(p.phases[0].tags).toEqual([]);       // tired on 4 of 12 days = 33%
    expect(p.lowest).toBeNull();
  });
});

describe('analyzeCycle: forecast versus what happened', () => {
  const passed = (a: ReturnType<typeof analyzeCycle>) =>
    [...a.expected].filter(([, v]) => v === 'passed').map(([d]) => d);

  it('replays the forecast made before each period and records how far off it was', () => {
    const days = ['2026-08-01', '2026-08-29', '2026-09-29'].flatMap((s) => period(s, 4));
    const a = analyzeCycle(days, '2026-10-05');
    expect(a.shifts).toEqual([
      { forecast: '2026-08-29', actual: '2026-08-29', days: 0 },
      { forecast: '2026-09-26', actual: '2026-09-29', days: 3 },
    ]);
    expect(a.lastShift).toEqual({ forecast: '2026-09-26', actual: '2026-09-29', days: 3 });
  });

  it('leaves a dashed marker on forecast days that did not happen, and none where it did', () => {
    const days = ['2026-08-01', '2026-08-29', '2026-09-29'].flatMap((s) => period(s, 4));
    const a = analyzeCycle(days, '2026-10-05');
    expect(passed(a)).toEqual(['2026-09-26', '2026-09-27', '2026-09-28']);
    // phase shading is untouched by the overlay
    expect(a.marks.get('2026-09-26')).toEqual({ kind: 'lower', phase: 'premenstrual' });
    expect(a.marks.get('2026-09-29')).toEqual({ kind: 'period', phase: 'period' });
  });

  it('adjusts the next prediction using the cycle that just happened', () => {
    const days = ['2026-08-01', '2026-08-29', '2026-09-29'].flatMap((s) => period(s, 4));
    const a = analyzeCycle(days, '2026-10-05');
    expect(a.cycleSamples).toBe(2);
    expect(a.usualCycle).toBe(30);        // mean of 28 and 31, rounded
    expect(a.nextStart).toBe('2026-10-29');
  });

  it('shows an early period as the forecast days that never came', () => {
    const days = ['2026-08-01', '2026-08-29', '2026-09-22'].flatMap((s) => period(s, 4));
    const a = analyzeCycle(days, '2026-10-05');
    expect(a.lastShift?.days).toBe(-4);
    expect(passed(a)).toEqual(['2026-09-26', '2026-09-27', '2026-09-28', '2026-09-29']);
  });

  it('draws nothing extra when every period came right on time', () => {
    const days = ['2026-08-01', '2026-08-29', '2026-09-26'].flatMap((s) => period(s, 4));
    const a = analyzeCycle(days, '2026-10-05');
    expect(a.shifts.map((s) => s.days)).toEqual([0, 0]);
    expect(a.expected.size).toBe(0);
  });

  it('never marks forecast days that are still in the future', () => {
    const days = ['2026-08-01', '2026-08-29', '2026-09-22'].flatMap((s) => period(s, 4));
    const a = analyzeCycle(days, '2026-09-24');
    expect(a.lastShift?.days).toBe(-4);
    expect(a.expected.size).toBe(0);
  });

  it('skips a logging gap instead of calling it a shift', () => {
    const days = [...period('2026-03-01', 3), ...period('2026-07-01', 3), ...period('2026-07-29', 3)];
    const a = analyzeCycle(days, '2026-08-05');
    expect(a.shifts).toEqual([{ forecast: '2026-07-29', actual: '2026-07-29', days: 0 }]);
  });

  it('has no shifts with a single period', () => {
    const a = analyzeCycle(period('2026-12-01'), '2026-12-11');
    expect(a.shifts).toEqual([]);
    expect(a.lastShift).toBeNull();
    expect(a.expected.size).toBe(0);
  });

  it('follows an edit: fixing a wrong start date rewrites the replayed forecast', () => {
    const wrong = ['2026-08-01', '2026-08-29', '2026-09-29'].flatMap((s) => period(s, 4));
    const fixed = ['2026-08-01', '2026-08-29', '2026-09-26'].flatMap((s) => period(s, 4));
    expect(analyzeCycle(wrong, '2026-10-05').lastShift?.days).toBe(3);
    expect(analyzeCycle(fixed, '2026-10-05').lastShift?.days).toBe(0);
  });
});

describe('analyzeCycle: a late period', () => {
  const pending = (a: ReturnType<typeof analyzeCycle>) =>
    [...a.expected].filter(([, v]) => v === 'pending').map(([d]) => d);

  it('keeps the dashed marker on the days it was expected, up to today', () => {
    const a = analyzeCycle(period('2026-11-01'), '2026-12-01');
    expect(a.lateBy).toBe(2);
    expect(pending(a)).toEqual(['2026-11-29', '2026-11-30', '2026-12-01']);
  });

  it('stops after the usual period length when it is very late', () => {
    const a = analyzeCycle(period('2026-11-01'), '2026-12-10');
    expect(pending(a)).toEqual(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03']);
  });

  it('marks nothing before the expected day', () => {
    const a = analyzeCycle(period('2026-11-13'), '2026-12-11');   // expected today
    expect(a.lateBy).toBe(0);
    expect(a.expected.size).toBe(0);
  });

  it('goes quiet and marks stale after 60 days without a new period', () => {
    const fresh = analyzeCycle(period('2026-10-01'), '2026-11-30');
    expect(fresh.stale).toBe(false);
    const old = analyzeCycle(period('2026-10-01'), '2026-12-01');
    expect(old.stale).toBe(true);
    expect([...old.expected.values()]).not.toContain('pending');
  });

  it('is never stale when nothing is logged', () => {
    expect(analyzeCycle([], '2026-12-01').stale).toBe(false);
  });
});

describe('closeTo: a period being added next to existing ones', () => {
  const runs = [{ start: '2026-11-01', end: '2026-11-05' }, { start: '2026-11-29', end: '2026-12-03' }];

  it('says nothing when the new period is far from every other one', () => {
    expect(closeTo(runs, '2026-10-01', 4)).toBeNull();
    expect(closeTo([], '2026-10-01', 4)).toBeNull();
  });

  it('says they will be joined when the new days touch an existing period', () => {
    expect(closeTo(runs, '2026-11-04', 4)).toEqual({ kind: 'joined', start: '2026-11-01' });
    expect(closeTo(runs, '2026-11-07', 3)).toEqual({ kind: 'joined', start: '2026-11-01' });   // one unlogged day apart
    expect(closeTo(runs, '2026-11-26', 3)).toEqual({ kind: 'joined', start: '2026-11-29' });   // ends the day before it
  });

  it('says it will count as the same cycle when it starts within 14 days of another start', () => {
    expect(closeTo(runs, '2026-11-15', 2)).toEqual({ kind: 'close', start: '2026-11-01', apart: 14 });
    expect(closeTo(runs, '2026-11-16', 2)).toEqual({ kind: 'close', start: '2026-11-29', apart: 13 });
  });

  it('stops warning at 15 days', () => {
    expect(closeTo([runs[0]], '2026-11-16', 2)).toBeNull();
    expect(closeTo([runs[0]], '2026-10-17', 2)).toBeNull();
  });

  it('picks the nearest period when two are close', () => {
    const tight = [{ start: '2026-11-01', end: '2026-11-03' }, { start: '2026-11-20', end: '2026-11-22' }];
    expect(closeTo(tight, '2026-11-12', 1)).toEqual({ kind: 'close', start: '2026-11-20', apart: 8 });
  });
});
