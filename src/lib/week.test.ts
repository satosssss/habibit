import { describe, expect, it } from 'vitest';
import { cellState, summarizeWeek, weekDays, weekHabits, weekRangeLabel, weekStart } from './week';
import type { Entry, Habit } from './types';

const habit = (id: string, over: Partial<Habit> = {}): Habit => ({
  id, name: id, icon: 'target', color: '#6366f1', category: 'Morning', intention: 'Study',
  type: 'boolean', target: 1, unit: '', frequency: [0, 1, 2, 3, 4, 5, 6], order: 0, createdAt: 0, ...over,
});
const e = (habitId: string, date: string, value = 1): Entry => ({ id: `${habitId}_${date}`, habitId, date, value, timestamp: 0 });

// 2026-04-27 is a Monday; 2026-05-03 is the Sunday that ends that week.
const MON = '2026-04-27';

describe('weekStart / weekDays', () => {
  it('maps every day of the week to its Monday', () => {
    for (const day of ['2026-04-27', '2026-04-28', '2026-04-29', '2026-04-30', '2026-05-01', '2026-05-02', '2026-05-03']) {
      expect(weekStart(day)).toBe(MON);
    }
  });

  it('the next day starts a new week', () => {
    expect(weekStart('2026-05-04')).toBe('2026-05-04');
  });

  it('crosses month and year boundaries correctly', () => {
    expect(weekStart('2026-01-01')).toBe('2025-12-29');        // a Thursday
    expect(weekStart('2024-03-01')).toBe('2024-02-26');        // leap year
  });

  it('lists seven consecutive days from Monday, even across a DST change', () => {
    expect(weekDays(MON)).toEqual(['2026-04-27', '2026-04-28', '2026-04-29', '2026-04-30', '2026-05-01', '2026-05-02', '2026-05-03']);
    expect(weekDays('2026-03-02')).toHaveLength(7);            // US DST starts 8 Mar
    expect(weekDays('2026-03-02')[6]).toBe('2026-03-08');
    expect(weekDays('2026-10-26')[6]).toBe('2026-11-01');      // US DST ends 1 Nov
  });
});

describe('weekRangeLabel', () => {
  it('uses one year when the week sits in a single year', () => {
    expect(weekRangeLabel(MON)).toBe('Apr 27 – May 3, 2026');
    expect(weekRangeLabel('2026-06-01')).toBe('Jun 1 – Jun 7, 2026');
  });
  it('shows both years across New Year', () => {
    expect(weekRangeLabel('2025-12-29')).toBe('Dec 29, 2025 – Jan 4, 2026');
  });
});

describe('cellState', () => {
  const today = '2026-04-29';                                  // Wednesday
  const h = habit('h');
  const q = habit('q', { type: 'quantity', target: 8, unit: 'cups' });

  it('future days are locked', () => {
    expect(cellState(h, '2026-04-30', 0, today)).toBe('future');
    expect(cellState(h, '2026-04-30', 1, today)).toBe('future');
  });
  it('a scheduled, completed day is done; a scheduled, empty day is open', () => {
    expect(cellState(h, '2026-04-27', 1, today)).toBe('done');
    expect(cellState(h, '2026-04-27', 0, today)).toBe('open');
    expect(cellState(h, today, 0, today)).toBe('open');        // today is not future
  });
  it('partial quantity progress is partial; full is done; over the target is done', () => {
    expect(cellState(q, '2026-04-27', 3, today)).toBe('partial');
    expect(cellState(q, '2026-04-27', 8, today)).toBe('done');
    expect(cellState(q, '2026-04-27', 99, today)).toBe('done');
  });
  it('an unscheduled weekday is off, unless something was completed (a bonus), which stays toggleable', () => {
    const weekdays = habit('w', { frequency: [1, 2, 3, 4, 5] });
    expect(cellState(weekdays, '2026-05-02', 0, '2026-05-03')).toBe('off');        // Saturday
    expect(cellState(weekdays, '2026-05-02', 1, '2026-05-03')).toBe('done');
  });
  it('days before the habit existed and paused days are off', () => {
    const young = habit('y', { createdAt: Date.parse('2026-04-29T10:00:00') });
    expect(cellState(young, '2026-04-27', 0, today)).toBe('off');
    expect(cellState(young, today, 0, today)).toBe('open');
    const paused = habit('p', { pauses: [{ from: '2026-04-27', to: '2026-04-29' }] });
    expect(cellState(paused, '2026-04-28', 0, today)).toBe('off');
    expect(cellState(paused, '2026-04-29', 0, today)).toBe('open');
  });
});

describe('weekHabits', () => {
  it('lists habits scheduled at least once that week, sorted by category then order', () => {
    const list = weekHabits([
      habit('b', { category: 'Morning', order: 1 }),
      habit('a', { category: 'Morning', order: 0 }),
      habit('c', { category: 'Evening', order: 0 }),
    ], [], MON);
    expect(list.map((x) => x.id)).toEqual(['c', 'a', 'b']);
  });

  it('leaves out a habit that was archived before the week and one created after it', () => {
    const list = weekHabits([
      habit('old', { pauses: [{ from: '2026-04-20' }] }),
      habit('new', { createdAt: Date.parse('2026-05-10T00:00:00') }),
      habit('ok'),
    ], [], MON);
    expect(list.map((x) => x.id)).toEqual(['ok']);
  });

  it('keeps a habit archived mid-week, because it was scheduled before that', () => {
    expect(weekHabits([habit('mid', { pauses: [{ from: '2026-04-30' }] })], [], MON).map((x) => x.id)).toEqual(['mid']);
  });

  it('keeps a habit that has a completion that week even if it was never scheduled then', () => {
    const odd = habit('odd', { frequency: [1], createdAt: Date.parse('2026-05-10T00:00:00') });
    expect(weekHabits([odd], [e('odd', '2026-04-29')], MON).map((x) => x.id)).toEqual(['odd']);
  });
});

describe('summarizeWeek', () => {
  it('computes rate, completions, best day and top habit', () => {
    const a = habit('a', { name: 'Water' });
    const b = habit('b', { name: 'Run', frequency: [1, 3, 5] });          // Mon, Wed, Fri
    const entries = [
      e('a', '2026-04-27'), e('a', '2026-04-28'), e('a', '2026-04-29'),   // a: Mon-Wed
      e('b', '2026-04-27'), e('b', '2026-04-29'),                          // b: Mon, Wed
    ];
    const out = summarizeWeek([a, b], entries, MON, '2026-04-30');         // Thursday
    // Mon..Thu: a scheduled 4, b scheduled Mon+Wed = 2 → 6 scheduled; 5 done
    expect(out.rate).toEqual({ completed: 5, scheduled: 6, rate: 5 / 6 });
    expect(out.completions).toBe(5);
    expect(out.bestDay).toEqual({ date: '2026-04-27', count: 2 });          // Mon and Wed tie at 2; earliest wins
    expect(out.topHabit).toMatchObject({ days: 3, scheduled: 4 });
    expect(out.topHabit?.habit.id).toBe('a');
  });

  it('never counts days that have not happened yet, so the rate is not deflated mid-week', () => {
    const out = summarizeWeek([habit('a')], [e('a', '2026-04-27')], MON, '2026-04-27');
    expect(out.rate).toEqual({ completed: 1, scheduled: 1, rate: 1 });
  });

  it('a future week is all zeros and nulls', () => {
    const out = summarizeWeek([habit('a')], [], '2026-05-04', '2026-04-30');
    expect(out.rate).toEqual({ completed: 0, scheduled: 0, rate: 0 });
    expect(out.completions).toBe(0);
    expect(out.bestDay).toBeNull();
    expect(out.topHabit).toBeNull();
  });

  it('a week with nothing done has no best day or top habit', () => {
    const out = summarizeWeek([habit('a')], [], MON, '2026-05-03');
    expect(out.rate).toEqual({ completed: 0, scheduled: 7, rate: 0 });
    expect(out.bestDay).toBeNull();
    expect(out.topHabit).toBeNull();
  });

  it('counts a bonus completion in completions and best day, but not in the rate', () => {
    const weekdays = habit('w', { frequency: [1, 2, 3, 4, 5] });
    const out = summarizeWeek([weekdays], [e('w', '2026-05-02')], MON, '2026-05-03');   // done on Saturday
    expect(out.completions).toBe(1);
    expect(out.rate.completed).toBe(0);
    expect(out.bestDay).toEqual({ date: '2026-05-02', count: 1 });
  });

  it('ignores entries from outside the week and from other days of other weeks', () => {
    const out = summarizeWeek([habit('a')], [e('a', '2026-04-26'), e('a', '2026-05-04')], MON, '2026-05-10');
    expect(out.completions).toBe(0);
  });

  it('partial quantity progress does not count as a completion', () => {
    const q = habit('q', { type: 'quantity', target: 8, unit: 'cups' });
    const out = summarizeWeek([q], [e('q', '2026-04-27', 3), e('q', '2026-04-28', 8)], MON, '2026-04-30');
    expect(out.completions).toBe(1);
    expect(out.topHabit).toMatchObject({ days: 1 });
  });

  it('breaks a top-habit tie by display order, so the answer is stable', () => {
    const first = habit('first', { order: 0 });
    const second = habit('second', { order: 1 });
    const out = summarizeWeek([second, first], [e('first', '2026-04-27'), e('second', '2026-04-27')], MON, '2026-04-30');
    expect(out.topHabit?.habit.id).toBe('first');
  });
});
