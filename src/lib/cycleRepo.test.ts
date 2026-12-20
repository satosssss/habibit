import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from './db';
import { clearAll, exportState, importState, putHabit, resetToEmpty } from './repo';
import {
  countCycleDays, deleteCycleLog, getCycleDay, listCycleDays, saveCycleDay, undoCycleDay,
} from './cycleRepo';
import type { Habit } from './types';

const TODAY = '2026-12-11';
const habit: Habit = {
  id: 'h1', name: 'Read', icon: 'target', color: '#6366f1', category: 'Morning',
  intention: 'Do Hard Things', type: 'boolean', target: 1, unit: '', frequency: [0, 1, 2, 3, 4, 5, 6],
  order: 0, createdAt: 1,
};

beforeEach(async () => { await clearAll(); vi.restoreAllMocks(); });

describe('saveCycleDay', () => {
  it('stores a day and returns the row before and after', async () => {
    const r = await saveCycleDay({ date: '2026-12-10', flow: 'heavy', mood: 2, tags: ['cramps'] }, TODAY);
    expect(r.before).toBeNull();
    expect(r.after).toMatchObject({ date: '2026-12-10', flow: 'heavy', mood: 2, tags: ['cramps'] });
    expect(await getCycleDay('2026-12-10')).toEqual(r.after);
  });

  it('dedupes feelings and keeps the list order', async () => {
    const r = await saveCycleDay({ date: TODAY, tags: ['sad', 'cramps', 'sad'] }, TODAY);
    expect(r.after?.tags).toEqual(['cramps', 'sad']);
  });

  it('drops empty fields and deletes a day that ends up empty', async () => {
    await saveCycleDay({ date: TODAY, flow: 'light' }, TODAY);
    const r = await saveCycleDay({ date: TODAY, tags: [] }, TODAY);
    expect(r.before?.flow).toBe('light');
    expect(r.after).toBeNull();
    expect(await countCycleDays()).toBe(0);
  });

  it('never stores keys it was not given', async () => {
    const r = await saveCycleDay({ date: TODAY, mood: 4 }, TODAY);
    expect(Object.keys(r.after ?? {}).sort()).toEqual(['date', 'mood', 'updatedAt']);
  });

  it.each([
    ['a future day', { date: '2026-12-12', flow: 'light' }],
    ['a malformed date', { date: '2026-13-01', flow: 'light' }],
    ['an unknown flow', { date: TODAY, flow: 'gushing' }],
    ['a mood out of range', { date: TODAY, mood: 6 }],
    ['a fractional mood', { date: TODAY, mood: 2.5 }],
    ['an unknown feeling', { date: TODAY, tags: ['hungry'] }],
  ])('rejects %s and writes nothing', async (_name, input) => {
    await expect(saveCycleDay(input as never, TODAY)).rejects.toThrow();
    expect(await countCycleDays()).toBe(0);
  });

  it('gives every write a newer updatedAt, even within the same millisecond', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(5000);
    const a = await saveCycleDay({ date: TODAY, mood: 3 }, TODAY);
    const b = await saveCycleDay({ date: TODAY, mood: 4 }, TODAY);
    expect(b.after!.updatedAt).toBeGreaterThan(a.after!.updatedAt);
  });
});

describe('undoCycleDay', () => {
  it('puts the previous row back', async () => {
    const first = await saveCycleDay({ date: TODAY, flow: 'light' }, TODAY);
    const second = await saveCycleDay({ date: TODAY, flow: 'heavy', mood: 1 }, TODAY);
    expect(await undoCycleDay(TODAY, second.before, second.after)).toBe(true);
    expect(await getCycleDay(TODAY)).toEqual(first.after);
  });

  it('removes a row that did not exist before', async () => {
    const r = await saveCycleDay({ date: TODAY, mood: 5 }, TODAY);
    expect(await undoCycleDay(TODAY, r.before, r.after)).toBe(true);
    expect(await getCycleDay(TODAY)).toBeUndefined();
  });

  it('restores a row that the save deleted', async () => {
    const first = await saveCycleDay({ date: TODAY, flow: 'light' }, TODAY);
    const cleared = await saveCycleDay({ date: TODAY }, TODAY);
    expect(await undoCycleDay(TODAY, cleared.before, cleared.after)).toBe(true);
    expect(await getCycleDay(TODAY)).toEqual(first.after);
  });

  it('refuses when the day changed again since', async () => {
    const r = await saveCycleDay({ date: TODAY, mood: 5 }, TODAY);
    const newer = await saveCycleDay({ date: TODAY, mood: 2 }, TODAY);
    expect(await undoCycleDay(TODAY, r.before, r.after)).toBe(false);
    expect(await getCycleDay(TODAY)).toEqual(newer.after);
  });

  it('refuses when a deleted day was logged again since', async () => {
    await saveCycleDay({ date: TODAY, flow: 'light' }, TODAY);
    const cleared = await saveCycleDay({ date: TODAY }, TODAY);
    const relogged = await saveCycleDay({ date: TODAY, mood: 3 }, TODAY);
    expect(await undoCycleDay(TODAY, cleared.before, cleared.after)).toBe(false);
    expect(await getCycleDay(TODAY)).toEqual(relogged.after);
  });
});

describe('the cycle log stays private and separate', () => {
  it('lists days sorted by date', async () => {
    await saveCycleDay({ date: '2026-12-09', mood: 3 }, TODAY);
    await saveCycleDay({ date: '2026-12-01', flow: 'light' }, TODAY);
    expect((await listCycleDays()).map((d) => d.date)).toEqual(['2026-12-01', '2026-12-09']);
  });

  it('is never part of an export', async () => {
    await saveCycleDay({ date: TODAY, flow: 'heavy' }, TODAY);
    const data = await exportState();
    expect(Object.keys(data).sort()).toEqual(['badges', 'challenges', 'entries', 'habits', 'profile']);
    expect(JSON.stringify(data)).not.toContain('heavy');
  });

  it('survives an import', async () => {
    await saveCycleDay({ date: TODAY, flow: 'heavy' }, TODAY);
    await importState({ habits: [habit], entries: [] });
    expect(await countCycleDays()).toBe(1);
  });

  it('leaves no tombstones and no sync stamp', async () => {
    const r = await saveCycleDay({ date: TODAY, flow: 'heavy' }, TODAY);
    await deleteCycleLog();
    expect(await db.tombstones.count()).toBe(0);
    expect(r.after).not.toHaveProperty('modifiedAt');
  });

  it('is erased by Reset data, with the habits', async () => {
    await putHabit(habit);
    await saveCycleDay({ date: TODAY, flow: 'heavy' }, TODAY);
    await resetToEmpty();
    expect(await countCycleDays()).toBe(0);
  });

  it('deleteCycleLog clears only the cycle log', async () => {
    await putHabit(habit);
    await saveCycleDay({ date: TODAY, flow: 'heavy' }, TODAY);
    await deleteCycleLog();
    expect(await countCycleDays()).toBe(0);
    expect(await db.habits.count()).toBe(1);
  });
});
