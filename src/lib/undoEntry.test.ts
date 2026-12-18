import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { clearAll, putEntry, putHabit, undoEntry } from './repo';
import type { Habit } from './types';

const DATE = '2026-06-10';
const qty: Habit = {
  id: 'q1', name: 'Drink Water', icon: 'target', color: '#6366f1', category: 'Health',
  intention: 'Feel Better', type: 'quantity', target: 8, unit: 'cups',
  frequency: [0, 1, 2, 3, 4, 5, 6], order: 0, createdAt: 0,
};
const id = `q1_${DATE}`;

beforeEach(async () => {
  await clearAll();
  await putHabit(qty);
});

describe('undoEntry (UI refresh: Undo pill)', () => {
  it('restores the previous value when it matches what the change wrote', async () => {
    await putEntry('q1', DATE, 3);
    await putEntry('q1', DATE, 4);
    expect(await undoEntry('q1', DATE, 4, 3)).toBe(true);
    expect((await db.entries.get(id))?.value).toBe(3);
  });

  it('restores ABSENCE: undoing the first change removes the entry instead of leaving a recorded zero', async () => {
    await putEntry('q1', DATE, 1);
    expect(await undoEntry('q1', DATE, 1, undefined)).toBe(true);
    expect(await db.entries.get(id)).toBeUndefined();
  });

  it('leaves a tombstone when it removes the entry, so a later sync sees the deletion', async () => {
    await putEntry('q1', DATE, 1);
    await undoEntry('q1', DATE, 1, undefined);
    expect(await db.tombstones.get(`entry:${id}`)).toMatchObject({ kind: 'entry', rowId: id });
  });

  it('keeps an explicit zero as a zero (the person had unticked it before)', async () => {
    await putEntry('q1', DATE, 0);
    await putEntry('q1', DATE, 8);
    expect(await undoEntry('q1', DATE, 8, 0)).toBe(true);
    expect((await db.entries.get(id))?.value).toBe(0);
  });

  it('refuses to overwrite a newer value: if the entry changed since, Undo does nothing', async () => {
    await putEntry('q1', DATE, 4);
    await putEntry('q1', DATE, 6);                      // changed by something else afterwards
    expect(await undoEntry('q1', DATE, 4, 3)).toBe(false);
    expect((await db.entries.get(id))?.value).toBe(6);
  });

  it('does nothing when the entry no longer exists', async () => {
    expect(await undoEntry('q1', DATE, 4, 3)).toBe(false);
    expect(await db.entries.get(id)).toBeUndefined();
  });

  it('never restores above the target even if asked to', async () => {
    await putEntry('q1', DATE, 5);
    expect(await undoEntry('q1', DATE, 5, 50)).toBe(true);
    expect((await db.entries.get(id))?.value).toBe(8);
  });

  it('restores a non-finite previous value as zero, never NaN', async () => {
    await putEntry('q1', DATE, 5);
    expect(await undoEntry('q1', DATE, 5, Number.NaN)).toBe(true);
    expect((await db.entries.get(id))?.value).toBe(0);
  });

  it('stamps modifiedAt on a restore, because it is a real change for sync', async () => {
    await putEntry('q1', DATE, 5);
    const before = (await db.entries.get(id))!.modifiedAt!;
    await new Promise((resolve) => setTimeout(resolve, 5));
    await undoEntry('q1', DATE, 5, 2);
    expect((await db.entries.get(id))!.modifiedAt!).toBeGreaterThan(before);
  });

  it('is all-or-nothing: a second undo of the same change is refused', async () => {
    await putEntry('q1', DATE, 4);
    await putEntry('q1', DATE, 5);
    expect(await undoEntry('q1', DATE, 5, 4)).toBe(true);
    expect(await undoEntry('q1', DATE, 5, 4)).toBe(false);
    expect((await db.entries.get(id))?.value).toBe(4);
  });
});
