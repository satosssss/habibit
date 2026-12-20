import { beforeEach, describe, expect, it } from 'vitest';
import { db } from './db';
import { clearAll, putHabit, restorePauses } from './repo';
import type { Habit } from './types';

const qty: Habit = {
  id: 'q1', name: 'Drink Water', icon: 'target', color: '#6366f1', category: 'Health',
  intention: 'Feel Better', type: 'quantity', target: 8, unit: 'cups',
  frequency: [0, 1, 2, 3, 4, 5, 6], order: 0, createdAt: 0,
};
beforeEach(async () => { await clearAll(); });

describe('restorePauses (archive Undo)', () => {
  const base: Habit = { ...qty, id: 'p1', name: 'Pausable' };
  beforeEach(async () => { await putHabit(base); });

  it('puts the previous pauses back while the habit still has the ones the change wrote', async () => {
    await putHabit({ ...base, pauses: [{ from: '2026-06-10' }] });
    expect(await restorePauses('p1', [{ from: '2026-06-10' }], undefined)).toBe(true);
    const row = await db.habits.get('p1');
    expect(row?.pauses).toBeUndefined();
    expect('pauses' in (row ?? {})).toBe(false);          // the key is removed, not left as undefined
  });

  it('can reopen an earlier pause (Undo of a restore)', async () => {
    await putHabit({ ...base, pauses: [{ from: '2026-06-10', to: '2026-06-20' }] });
    expect(await restorePauses('p1', [{ from: '2026-06-10', to: '2026-06-20' }], [{ from: '2026-06-10' }])).toBe(true);
    expect((await db.habits.get('p1'))?.pauses).toEqual([{ from: '2026-06-10' }]);
  });

  it('refuses when the habit changed since, and never overwrites other fields', async () => {
    await putHabit({ ...base, name: 'Renamed', pauses: [{ from: '2026-06-10', to: '2026-06-12' }] });
    expect(await restorePauses('p1', [{ from: '2026-06-10' }], undefined)).toBe(false);
    expect((await db.habits.get('p1'))?.pauses).toEqual([{ from: '2026-06-10', to: '2026-06-12' }]);
  });

  it('keeps every other field exactly as it is, including an edit made in between', async () => {
    await putHabit({ ...base, pauses: [{ from: '2026-06-10' }] });
    await putHabit({ ...base, name: 'Edited meanwhile', pauses: [{ from: '2026-06-10' }] });
    expect(await restorePauses('p1', [{ from: '2026-06-10' }], undefined)).toBe(true);
    expect((await db.habits.get('p1'))?.name).toBe('Edited meanwhile');
  });

  it('does nothing for a habit that no longer exists', async () => {
    expect(await restorePauses('ghost', [{ from: '2026-06-10' }], undefined)).toBe(false);
  });
});
