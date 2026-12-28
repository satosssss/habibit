import { describe, expect, it } from 'vitest';
import { archivedHabit, isArchived, isPausedOn, normalizePauses, restoredHabit } from './archive';
import type { Habit } from './types';

const habit = (over: Partial<Habit> = {}): Habit => ({
  id: 'h1', name: 'Read', icon: 'target', color: '#6366f1', category: 'Morning', intention: 'Study',
  type: 'boolean', target: 1, unit: '', frequency: [0, 1, 2, 3, 4, 5, 6], order: 0, createdAt: 0, ...over,
});

describe('isPausedOn / isArchived', () => {
  it('a habit with no pauses is never paused or archived', () => {
    expect(isPausedOn(habit(), '2026-06-10')).toBe(false);
    expect(isArchived(habit())).toBe(false);
  });

  it('a closed pause covers [from, to): paused on from, active again on to', () => {
    const h = habit({ pauses: [{ from: '2026-06-10', to: '2026-06-15' }] });
    expect(isPausedOn(h, '2026-06-09')).toBe(false);
    expect(isPausedOn(h, '2026-06-10')).toBe(true);
    expect(isPausedOn(h, '2026-06-14')).toBe(true);
    expect(isPausedOn(h, '2026-06-15')).toBe(false);
    expect(isArchived(h)).toBe(false);
  });

  it('an open pause runs to the end of time and means archived', () => {
    const h = habit({ pauses: [{ from: '2026-06-10' }] });
    expect(isPausedOn(h, '2026-06-09')).toBe(false);
    expect(isPausedOn(h, '2026-06-10')).toBe(true);
    expect(isPausedOn(h, '2030-01-01')).toBe(true);
    expect(isArchived(h)).toBe(true);
  });

  it('several pauses are all honoured', () => {
    const h = habit({ pauses: [{ from: '2026-01-01', to: '2026-01-10' }, { from: '2026-03-01', to: '2026-03-05' }] });
    expect(isPausedOn(h, '2026-01-05')).toBe(true);
    expect(isPausedOn(h, '2026-02-01')).toBe(false);
    expect(isPausedOn(h, '2026-03-02')).toBe(true);
  });

  it('an empty list means not archived', () => {
    expect(isArchived(habit({ pauses: [] }))).toBe(false);
  });
});

describe('archivedHabit', () => {
  it('opens a pause today without touching anything else', () => {
    const h = habit();
    const out = archivedHabit(h, '2026-06-10');
    expect(out.pauses).toEqual([{ from: '2026-06-10' }]);
    expect({ ...out, pauses: undefined }).toEqual({ ...h, pauses: undefined });
    expect(h.pauses).toBeUndefined();                        // input is not mutated
  });

  it('is idempotent: archiving an archived habit changes nothing', () => {
    const once = archivedHabit(habit(), '2026-06-10');
    expect(archivedHabit(once, '2026-06-12')).toBe(once);
  });

  it('keeps earlier closed pauses when archiving again', () => {
    const h = habit({ pauses: [{ from: '2026-01-01', to: '2026-01-10' }] });
    expect(archivedHabit(h, '2026-06-10').pauses).toEqual([
      { from: '2026-01-01', to: '2026-01-10' }, { from: '2026-06-10' },
    ]);
  });
});

describe('restoredHabit', () => {
  it('closes the open pause today, so the paused days stay unscheduled forever', () => {
    const out = restoredHabit(habit({ pauses: [{ from: '2026-06-10' }] }), '2026-06-20');
    expect(out.pauses).toEqual([{ from: '2026-06-10', to: '2026-06-20' }]);
    expect(isArchived(out)).toBe(false);
    expect(isPausedOn(out, '2026-06-15')).toBe(true);
    expect(isPausedOn(out, '2026-06-20')).toBe(false);
  });

  it('archive then restore on the same day cancels out (no empty pause left behind)', () => {
    const out = restoredHabit(archivedHabit(habit(), '2026-06-10'), '2026-06-10');
    expect(out.pauses).toBeUndefined();
  });

  it('keeps unrelated earlier pauses when the same-day pause cancels', () => {
    const h = habit({ pauses: [{ from: '2026-01-01', to: '2026-01-10' }] });
    const out = restoredHabit(archivedHabit(h, '2026-06-10'), '2026-06-10');
    expect(out.pauses).toEqual([{ from: '2026-01-01', to: '2026-01-10' }]);
  });

  it('restoring a habit that is not archived changes nothing', () => {
    const h = habit({ pauses: [{ from: '2026-01-01', to: '2026-01-10' }] });
    expect(restoredHabit(h, '2026-06-10')).toBe(h);
    const plain = habit();
    expect(restoredHabit(plain, '2026-06-10')).toBe(plain);
  });

  it('survives a full archive / restore / archive / restore cycle', () => {
    let h = habit();
    h = archivedHabit(h, '2026-01-01');
    h = restoredHabit(h, '2026-02-01');
    h = archivedHabit(h, '2026-03-01');
    h = restoredHabit(h, '2026-04-01');
    expect(h.pauses).toEqual([
      { from: '2026-01-01', to: '2026-02-01' }, { from: '2026-03-01', to: '2026-04-01' },
    ]);
    expect(isPausedOn(h, '2026-01-15')).toBe(true);
    expect(isPausedOn(h, '2026-02-15')).toBe(false);
    expect(isPausedOn(h, '2026-03-15')).toBe(true);
    expect(isPausedOn(h, '2026-04-15')).toBe(false);
  });
});

describe('normalizePauses (import repair)', () => {
  it('passes a valid list through, sorted by start', () => {
    expect(normalizePauses([{ from: '2026-03-01', to: '2026-03-05' }, { from: '2026-01-01', to: '2026-01-10' }]))
      .toEqual([{ from: '2026-01-01', to: '2026-01-10' }, { from: '2026-03-01', to: '2026-03-05' }]);
  });

  it('returns undefined for anything that is not a usable list', () => {
    for (const bad of [undefined, null, 'x', 5, {}, [], [{}], [{ from: 'nope' }], [null, 3]]) {
      expect(normalizePauses(bad)).toBeUndefined();
    }
  });

  it('drops invalid entries and keeps the valid ones', () => {
    expect(normalizePauses([{ from: 'bad' }, { from: '2026-02-30' }, { from: '2026-01-01', to: '2026-01-05' }]))
      .toEqual([{ from: '2026-01-01', to: '2026-01-05' }]);
  });

  it('drops a pause that ends before it starts, and one whose end is not a date', () => {
    expect(normalizePauses([{ from: '2026-05-10', to: '2026-05-01' }])).toBeUndefined();
    expect(normalizePauses([{ from: '2026-05-10', to: 'soon' }])).toEqual([{ from: '2026-05-10' }]);
  });

  it('drops an empty pause (from equals to)', () => {
    expect(normalizePauses([{ from: '2026-05-10', to: '2026-05-10' }])).toBeUndefined();
  });

  it('allows at most one open pause, and only the latest, so "archived" is unambiguous', () => {
    const out = normalizePauses([{ from: '2026-01-01' }, { from: '2026-06-01' }])!;
    expect(out).toEqual([{ from: '2026-01-01', to: '2026-06-01' }, { from: '2026-06-01' }]);
    expect(out.filter((p) => p.to === undefined)).toHaveLength(1);
  });

  it('closes an earlier open pause at the next pause start and keeps overlapping ones sane', () => {
    const out = normalizePauses([{ from: '2026-01-01', to: '2026-03-01' }, { from: '2026-02-01', to: '2026-04-01' }])!;
    for (let i = 1; i < out.length; i += 1) expect(out[i].from >= (out[i - 1].to ?? '9999')).toBe(true);
  });

  it('caps the list at 100 and keeps the most recent ones', () => {
    const day = (n: number) => {
      const d = new Date(2000, 0, 1 + n);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    const many = Array.from({ length: 300 }, (_, i) => ({ from: day(i * 3), to: day(i * 3 + 1) }));
    const out = normalizePauses(many)!;
    expect(out).toHaveLength(100);
    expect(out[0]).toEqual(many[200]);
    expect(out[99]).toEqual(many[299]);
  });

  it('does not mutate its input', () => {
    const input = [{ from: '2026-03-01', to: '2026-03-05' }, { from: '2026-01-01', to: '2026-01-10' }];
    const copy = JSON.parse(JSON.stringify(input));
    normalizePauses(input);
    expect(input).toEqual(copy);
  });
});
