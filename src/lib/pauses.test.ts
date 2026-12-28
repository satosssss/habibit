import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { habitStreaks } from './streaks';
import { buildDayStats, completionRate, isScheduled } from './stats';
import {
  clearAll, exportState, importState, putEntry, putHabit, setHabitArchived,
} from './repo';
import type { Entry, Habit } from './types';

const habit = (over: Partial<Habit> = {}): Habit => ({
  id: 'h1', name: 'Read', icon: 'target', color: '#6366f1', category: 'Morning', intention: 'Study',
  type: 'boolean', target: 1, unit: '', frequency: [0, 1, 2, 3, 4, 5, 6], order: 0, createdAt: 0, ...over,
});
const entry = (date: string, value = 1, habitId = 'h1'): Entry => ({
  id: `${habitId}_${date}`, habitId, date, value, timestamp: 0,
});

describe('isScheduled with pauses (spec P1)', () => {
  const h = habit({ pauses: [{ from: '2026-06-10', to: '2026-06-15' }] });
  it('is not scheduled on paused days and is scheduled around them', () => {
    expect(isScheduled(h, '2026-06-09')).toBe(true);
    expect(isScheduled(h, '2026-06-10')).toBe(false);
    expect(isScheduled(h, '2026-06-14')).toBe(false);
    expect(isScheduled(h, '2026-06-15')).toBe(true);
  });
  it('an archived habit is unscheduled from the archive day on, scheduled before it', () => {
    const a = habit({ pauses: [{ from: '2026-06-10' }] });
    expect(isScheduled(a, '2026-06-09')).toBe(true);
    expect(isScheduled(a, '2026-06-10')).toBe(false);
    expect(isScheduled(a, '2099-01-01')).toBe(false);
  });
});

describe('rates stay honest across a pause (spec P1)', () => {
  it('days before the archive keep counting, days after do not, and a restore does not rewrite the gap', () => {
    const h = habit({ pauses: [{ from: '2026-06-03', to: '2026-06-06' }] });
    const entries = [entry('2026-06-01'), entry('2026-06-02'), entry('2026-06-06'), entry('2026-06-07')];
    const stats = buildDayStats([h], entries, { from: '2026-06-01', to: '2026-06-07' });
    // 7 days, 3 paused (3, 4, 5): 4 scheduled, all 4 done
    expect(completionRate(stats)).toEqual({ completed: 4, scheduled: 4, rate: 1 });
    expect(stats.get('2026-06-04')!.scheduled).toBe(0);
  });

  it('a completion logged on a paused day still counts, as a bonus', () => {
    const h = habit({ pauses: [{ from: '2026-06-03', to: '2026-06-06' }] });
    const stats = buildDayStats([h], [entry('2026-06-04')], { from: '2026-06-01', to: '2026-06-07' });
    expect(stats.get('2026-06-04')).toMatchObject({ scheduled: 0, bonus: 1, active: true });
  });
});

describe('streaks across a pause (spec P2)', () => {
  it('paused days neither count nor break the streak', () => {
    const h = habit({ pauses: [{ from: '2026-06-03', to: '2026-06-06' }] });
    // done 1, 2, then paused 3-5, done 6, 7: one unbroken run of 4 on the 7th
    const streak = habitStreaks([h], [entry('2026-06-01'), entry('2026-06-02'), entry('2026-06-06'), entry('2026-06-07')], '2026-06-07');
    expect(streak.h1).toBe(4);
  });

  it('without the pause the same history is broken at the gap', () => {
    const streak = habitStreaks([habit()], [entry('2026-06-01'), entry('2026-06-02'), entry('2026-06-06'), entry('2026-06-07')], '2026-06-07');
    expect(streak.h1).toBe(2);
  });

  it('a missed day just after restoring does break it', () => {
    const h = habit({ pauses: [{ from: '2026-06-03', to: '2026-06-06' }] });
    const streak = habitStreaks([h], [entry('2026-06-01'), entry('2026-06-02'), entry('2026-06-07')], '2026-06-07');
    expect(streak.h1).toBe(1);                             // 6th was scheduled and missed
  });
});

describe('setHabitArchived (repo)', () => {
  beforeEach(async () => { await clearAll(); await putHabit(habit()); });

  it('archives with an open pause starting today, and restores by closing it', async () => {
    expect(await setHabitArchived('h1', true, '2026-06-10')).toBe(true);
    expect((await db.habits.get('h1'))?.pauses).toEqual([{ from: '2026-06-10' }]);
    expect(await setHabitArchived('h1', false, '2026-06-20')).toBe(true);
    expect((await db.habits.get('h1'))?.pauses).toEqual([{ from: '2026-06-10', to: '2026-06-20' }]);
  });

  it('is a no-op (returns false) when already in that state, or when the habit is gone', async () => {
    expect(await setHabitArchived('h1', false, '2026-06-10')).toBe(false);
    await setHabitArchived('h1', true, '2026-06-10');
    expect(await setHabitArchived('h1', true, '2026-06-11')).toBe(false);
    expect(await setHabitArchived('ghost', true, '2026-06-10')).toBe(false);
  });

  it('never touches the habit\'s history', async () => {
    await putEntry('h1', '2026-06-01', 1);
    await setHabitArchived('h1', true, '2026-06-10');
    expect((await db.entries.get('h1_2026-06-01'))?.value).toBe(1);
  });

  it('stamps modifiedAt so a later sync sees the change', async () => {
    const before = (await db.habits.get('h1'))!.modifiedAt!;
    await new Promise((resolve) => setTimeout(resolve, 5));
    await setHabitArchived('h1', true, '2026-06-10');
    expect((await db.habits.get('h1'))!.modifiedAt!).toBeGreaterThan(before);
  });
});

describe('export and import keep pauses (spec P5)', () => {
  beforeEach(async () => { await clearAll(); });

  it('round-trips an archived and a restored habit exactly', async () => {
    await putHabit(habit({ id: 'a', pauses: [{ from: '2026-06-10' }] }));
    await putHabit(habit({ id: 'b', pauses: [{ from: '2026-01-01', to: '2026-02-01' }] }));
    const dump = await exportState();
    await clearAll();
    await importState(dump);
    expect((await db.habits.get('a'))?.pauses).toEqual([{ from: '2026-06-10' }]);
    expect((await db.habits.get('b'))?.pauses).toEqual([{ from: '2026-01-01', to: '2026-02-01' }]);
  });

  it('repairs a hostile pauses field instead of rejecting the file', async () => {
    await importState({
      habits: [{ ...habit({ id: 'x' }), pauses: [{ from: 'nope' }, { from: '2026-06-10' }, 7] }],
      entries: [],
    });
    expect((await db.habits.get('x'))?.pauses).toEqual([{ from: '2026-06-10' }]);
  });

  it('a pauses value that is not a list is dropped, and the habit still imports', async () => {
    await importState({ habits: [{ ...habit({ id: 'y' }), pauses: 'all of june' }], entries: [] });
    const row = await db.habits.get('y');
    expect(row).toBeDefined();
    expect(row?.pauses).toBeUndefined();
  });

  it('an old export with no pauses imports unchanged', async () => {
    await importState({ habits: [habit({ id: 'z' })], entries: [] });
    expect((await db.habits.get('z'))?.pauses).toBeUndefined();
  });
});
