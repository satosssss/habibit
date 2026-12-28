import { beforeEach, describe, expect, it } from 'vitest';
import { generateCoachInsights } from './coach';
import { addDays } from './dates';
import { clearAll, putEntry, putHabit, recommendationHistory } from './repo';
import type { Entry, Habit } from './types';

const habit = (over: Partial<Habit> = {}): Habit => ({
  id: 'h1', name: 'Read', icon: 'target', color: '#6366f1', category: 'Morning', intention: 'Study',
  type: 'boolean', target: 1, unit: '', frequency: [0, 1, 2, 3, 4, 5, 6], order: 0, createdAt: 0,
  difficulty: 'medium', ...over,
});
const TODAY = '2026-06-10';
const run = (n: number, from = TODAY): Entry[] => Array.from({ length: n }, (_, i) => {
  const date = addDays(from, -i);
  return { id: `h1_${date}`, habitId: 'h1', date, value: 1, timestamp: 0 };
});

describe('the coach ignores archived habits (spec P3)', () => {
  it('control: a habit with a 20-day streak earns a level-up suggestion', () => {
    const insights = generateCoachInsights([habit()], run(20), TODAY);
    expect(insights.length).toBeGreaterThan(0);
  });

  it('the same habit, archived, earns nothing', () => {
    const archived = habit({ pauses: [{ from: TODAY }] });
    expect(generateCoachInsights([archived], run(20, addDays(TODAY, -1)), TODAY)).toEqual([]);
  });

  it('a restored habit is coached again', () => {
    const restored = habit({ pauses: [{ from: addDays(TODAY, -3), to: addDays(TODAY, -2) }] });
    expect(generateCoachInsights([restored], run(30), TODAY).length).toBeGreaterThan(0);
  });
});

describe('AI prompt history leaves archived habits out (spec P3)', () => {
  beforeEach(async () => { await clearAll(); });

  it('lists only active habit names', async () => {
    await putHabit(habit({ id: 'a', name: 'Active one' }));
    await putHabit(habit({ id: 'b', name: 'Old one', pauses: [{ from: '2026-01-01' }] }));
    await putEntry('a', TODAY, 1);
    const history = await recommendationHistory(TODAY);
    expect(history.habitNames).toEqual(['Active one']);
  });
});
