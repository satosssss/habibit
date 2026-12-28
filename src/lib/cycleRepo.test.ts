import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from './db';
import { clearAll, exportState, importState, putHabit, resetToEmpty } from './repo';
import {
  countCycleDays, deleteCycleLog, getCycleDay, listCycleDays, saveCycleDay, savePeriodRange, undoCycleDay, undoPeriodRange,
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

describe('savePeriodRange', () => {
  it('logs every day of the period with the chosen flow', async () => {
    const changes = await savePeriodRange({ start: '2026-12-05', days: 5, flow: 'medium' }, TODAY);
    expect(changes.map((c) => c.date)).toEqual(['2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08', '2026-12-09']);
    const rows = await listCycleDays();
    expect(rows.map((r) => [r.date, r.flow])).toEqual(changes.map((c) => [c.date, 'medium']));
    expect(changes.every((c) => c.before === null)).toBe(true);
  });

  it('keeps mood and feelings, and an existing period flow, on days already logged', async () => {
    await saveCycleDay({ date: '2026-12-06', mood: 2, tags: ['cramps'] }, TODAY);
    await saveCycleDay({ date: '2026-12-07', flow: 'heavy', mood: 4 }, TODAY);
    await savePeriodRange({ start: '2026-12-05', days: 3, flow: 'light' }, TODAY);
    expect(await getCycleDay('2026-12-06')).toMatchObject({ flow: 'light', mood: 2, tags: ['cramps'] });
    expect(await getCycleDay('2026-12-07')).toMatchObject({ flow: 'heavy', mood: 4 });
  });

  it('replaces spotting with the chosen flow', async () => {
    await saveCycleDay({ date: '2026-12-05', flow: 'spotting' }, TODAY);
    await savePeriodRange({ start: '2026-12-05', days: 1, flow: 'medium' }, TODAY);
    expect((await getCycleDay('2026-12-05'))?.flow).toBe('medium');
  });

  it('crosses a month boundary', async () => {
    const changes = await savePeriodRange({ start: '2026-11-29', days: 4, flow: 'light' }, TODAY);
    expect(changes.map((c) => c.date)).toEqual(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02']);
  });

  it('allows a period that ends today', async () => {
    const changes = await savePeriodRange({ start: '2026-12-09', days: 3, flow: 'medium' }, TODAY);
    expect(changes.at(-1)?.date).toBe(TODAY.slice(0, 8) + '11');
  });

  it.each([
    ['a start in the future', { start: '2026-12-12', days: 1, flow: 'medium' }],
    ['a range that runs past today', { start: '2026-12-10', days: 3, flow: 'medium' }],
    ['zero days', { start: '2026-12-05', days: 0, flow: 'medium' }],
    ['11 days', { start: '2026-11-01', days: 11, flow: 'medium' }],
    ['a fractional length', { start: '2026-12-05', days: 2.5, flow: 'medium' }],
    ['spotting as the flow', { start: '2026-12-05', days: 2, flow: 'spotting' }],
    ['a malformed start', { start: '2026-02-30', days: 2, flow: 'medium' }],
    ['a start more than 10 years ago', { start: '2015-12-01', days: 2, flow: 'medium' }],
  ])('rejects %s and writes nothing', async (_n, input) => {
    await expect(savePeriodRange(input as never, TODAY)).rejects.toThrow();
    expect(await countCycleDays()).toBe(0);
  });

  it('writes nothing at all when one day of the range is invalid', async () => {
    await expect(savePeriodRange({ start: '2026-12-10', days: 3, flow: 'medium' }, TODAY)).rejects.toThrow();
    expect(await countCycleDays()).toBe(0);
  });
});

describe('undoPeriodRange', () => {
  it('removes a range that did not exist before', async () => {
    const changes = await savePeriodRange({ start: '2026-12-05', days: 3, flow: 'medium' }, TODAY);
    expect(await undoPeriodRange(changes)).toBe(true);
    expect(await countCycleDays()).toBe(0);
  });

  it('restores days that already had data', async () => {
    const first = (await saveCycleDay({ date: '2026-12-06', mood: 2, tags: ['sad'] }, TODAY)).after!;
    const changes = await savePeriodRange({ start: '2026-12-05', days: 3, flow: 'medium' }, TODAY);
    expect(await undoPeriodRange(changes)).toBe(true);
    expect(await getCycleDay('2026-12-06')).toEqual(first);
    expect(await getCycleDay('2026-12-05')).toBeUndefined();
  });

  it('changes nothing if any day was edited since', async () => {
    const changes = await savePeriodRange({ start: '2026-12-05', days: 3, flow: 'medium' }, TODAY);
    const edited = (await saveCycleDay({ date: '2026-12-06', flow: 'heavy' }, TODAY)).after!;
    expect(await undoPeriodRange(changes)).toBe(false);
    expect(await countCycleDays()).toBe(3);
    expect(await getCycleDay('2026-12-06')).toEqual(edited);
  });
});
