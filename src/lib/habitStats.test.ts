import { describe, expect, it } from 'vitest';
import { habitSummary } from './habitStats';
import { habitStreaks } from './streaks';
import { addDays } from './dates';
import type { Entry, Habit } from './types';

const habit = (over: Partial<Habit> = {}): Habit => ({
  id: 'h1', name: 'Read', icon: 'target', color: '#6366f1', category: 'Morning', intention: 'Study',
  type: 'boolean', target: 1, unit: '', frequency: [0, 1, 2, 3, 4, 5, 6], order: 0, createdAt: 0, ...over,
});
const e = (date: string, value = 1, habitId = 'h1'): Entry => ({ id: `${habitId}_${date}`, habitId, date, value, timestamp: 0 });
const TODAY = '2026-06-10';
const days = (n: number, from = TODAY) => Array.from({ length: n }, (_, i) => addDays(from, -i));

describe('habitSummary', () => {
  it('is all zeros with no history', () => {
    expect(habitSummary(habit(), [], TODAY)).toEqual({ current: 0, best: 0, total: 0 });
  });

  it('counts a simple run as current, best and total', () => {
    const out = habitSummary(habit(), days(5).map((d) => e(d)), TODAY);
    expect(out).toEqual({ current: 5, best: 5, total: 5 });
  });

  it('best remembers an older, longer run after a miss; current is the newer run', () => {
    const old = days(7, '2026-05-20').map((d) => e(d));             // 7 in a row ending 20 May... then a long gap
    const recent = days(2).map((d) => e(d));
    const out = habitSummary(habit(), [...old, ...recent], TODAY);
    expect(out.current).toBe(2);
    expect(out.best).toBe(7);
    expect(out.total).toBe(9);
  });

  it('today not being done yet never breaks the current run or the best', () => {
    const out = habitSummary(habit(), days(3, addDays(TODAY, -1)).map((d) => e(d)), TODAY);   // yesterday and before, not today
    expect(out).toEqual({ current: 3, best: 3, total: 3 });
  });

  it('a missed scheduled day ends the run', () => {
    const out = habitSummary(habit(), [e('2026-06-05'), e('2026-06-06'), e('2026-06-08'), e('2026-06-09'), e('2026-06-10')], TODAY);
    expect(out).toMatchObject({ current: 3, best: 3, total: 5 });   // 7th missed
  });

  it('unscheduled weekdays neither count nor break', () => {
    // weekdays only (Mon-Fri). 2026-06-05 is Friday, 06-08 Monday.
    const h = habit({ frequency: [1, 2, 3, 4, 5] });
    const out = habitSummary(h, [e('2026-06-04'), e('2026-06-05'), e('2026-06-08'), e('2026-06-09'), e('2026-06-10')], TODAY);
    expect(out).toMatchObject({ current: 5, best: 5 });
  });

  it('paused days neither count nor break (spec P2)', () => {
    const h = habit({ pauses: [{ from: '2026-06-03', to: '2026-06-06' }] });
    const out = habitSummary(h, [e('2026-06-01'), e('2026-06-02'), e('2026-06-06'), e('2026-06-07'), e('2026-06-08'), e('2026-06-09'), e('2026-06-10')], TODAY);
    expect(out).toMatchObject({ current: 7, best: 7, total: 7 });
  });

  it('an archived habit has no current streak but keeps its best and total', () => {
    const h = habit({ pauses: [{ from: '2026-06-08' }] });
    const out = habitSummary(h, [e('2026-06-04'), e('2026-06-05'), e('2026-06-06'), e('2026-06-07')], TODAY);
    expect(out.current).toBe(0);
    expect(out.best).toBe(4);
    expect(out.total).toBe(4);
  });

  it('counts partial quantity entries as not completed, and a full one as completed', () => {
    const q = habit({ type: 'quantity', target: 8, unit: 'cups' });
    const out = habitSummary(q, [e('2026-06-10', 8), e('2026-06-09', 7), e('2026-06-08', 8)], TODAY);
    expect(out.total).toBe(2);
    expect(out.current).toBe(1);
  });

  it('ignores other habits\' entries and the seed marker', () => {
    const out = habitSummary(habit(), [e('2026-06-10'), e('2026-06-10', 1, 'other'), { id: '__seed__', habitId: '__seed__', date: '', value: 1, timestamp: 0 }], TODAY);
    expect(out.total).toBe(1);
  });

  it('agrees with habitStreaks on the current streak', () => {
    const h = habit({ frequency: [1, 2, 3, 4, 5], pauses: [{ from: '2026-05-25', to: '2026-05-30' }] });
    const entries = ['2026-05-22', '2026-05-23', '2026-06-01', '2026-06-02', '2026-06-04', '2026-06-05', '2026-06-08', '2026-06-09'].map((d) => e(d));
    expect(habitSummary(h, entries, TODAY).current).toBe(habitStreaks([h], entries, TODAY).h1);
  });

  it('does not mutate its inputs and is safe on large histories', () => {
    const entries = days(2000).map((d) => e(d));
    const copy = JSON.stringify(entries);
    const out = habitSummary(habit(), entries, TODAY);
    expect(JSON.stringify(entries)).toBe(copy);
    expect(out.total).toBe(2000);
    expect(out.best).toBe(2000);
  });
});
