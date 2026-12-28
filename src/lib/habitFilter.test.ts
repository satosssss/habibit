import { describe, expect, it } from 'vitest';
import { canReorder, countByView, filterHabits } from './habitFilter';
import type { Habit } from './types';

const h = (id: string, name: string, category: string, over: Partial<Habit> = {}): Habit => ({
  id, name, icon: 'target', color: '#6366f1', category, intention: 'Study', type: 'boolean', target: 1,
  unit: '', frequency: [0, 1, 2, 3, 4, 5, 6], order: 0, createdAt: 0, ...over,
});
const all = [
  h('a', 'Drink water', 'Health'),
  h('b', 'Morning run', 'Fitness', { intention: 'Be strong' }),
  h('c', 'Read 20 minutes', 'Learning'),
  h('d', 'Old meditation', 'Mindfulness', { pauses: [{ from: '2026-01-01' }] }),
  h('e', 'Paused then back', 'Health', { pauses: [{ from: '2026-01-01', to: '2026-02-01' }] }),
];
const f = (over = {}) => ({ query: '', category: '', view: 'active' as const, ...over });

describe('filterHabits', () => {
  it('active shows live and restored habits, archived shows only archived ones', () => {
    expect(filterHabits(all, f()).map((x) => x.id)).toEqual(['a', 'b', 'c', 'e']);
    expect(filterHabits(all, f({ view: 'archived' })).map((x) => x.id)).toEqual(['d']);
  });

  it('searches name, category and intention, case-insensitively, ignoring surrounding spaces', () => {
    expect(filterHabits(all, f({ query: '  WATER ' })).map((x) => x.id)).toEqual(['a']);
    expect(filterHabits(all, f({ query: 'fitness' })).map((x) => x.id)).toEqual(['b']);
    expect(filterHabits(all, f({ query: 'be strong' })).map((x) => x.id)).toEqual(['b']);
  });

  it('a query that matches nothing gives an empty list, not an error', () => {
    expect(filterHabits(all, f({ query: 'zzz' }))).toEqual([]);
  });

  it('treats regex characters in the query literally', () => {
    expect(filterHabits([h('x', 'Run (5k)', 'Fitness')], f({ query: '(5k' })).map((x) => x.id)).toEqual(['x']);
    expect(filterHabits(all, f({ query: '.*' }))).toEqual([]);
  });

  it('filters by an exact category', () => {
    expect(filterHabits(all, f({ category: 'Health' })).map((x) => x.id)).toEqual(['a', 'e']);
    expect(filterHabits(all, f({ category: 'health' }))).toEqual([]);        // exact, as the select offers it
  });

  it('combines the view, the query and the category', () => {
    expect(filterHabits(all, f({ category: 'Health', query: 'back' })).map((x) => x.id)).toEqual(['e']);
    expect(filterHabits(all, f({ view: 'archived', category: 'Mindfulness' })).map((x) => x.id)).toEqual(['d']);
    expect(filterHabits(all, f({ view: 'archived', category: 'Health' }))).toEqual([]);
  });

  it('does not mutate or reorder its input', () => {
    const copy = JSON.stringify(all);
    filterHabits(all, f({ query: 'r' }));
    expect(JSON.stringify(all)).toBe(copy);
  });
});

describe('countByView', () => {
  it('counts every habit once, ignoring the search and category', () => {
    expect(countByView(all)).toEqual({ active: 4, archived: 1 });
    expect(countByView([])).toEqual({ active: 0, archived: 0 });
  });
});

describe('canReorder', () => {
  it('only the unfiltered Active view can be reordered, so hidden habits never get colliding orders', () => {
    expect(canReorder(f())).toBe(true);
    expect(canReorder(f({ query: 'a' }))).toBe(false);
    expect(canReorder(f({ query: '   ' }))).toBe(true);        // blank search is no search
    expect(canReorder(f({ category: 'Health' }))).toBe(false);
    expect(canReorder(f({ view: 'archived' }))).toBe(false);
  });
});
