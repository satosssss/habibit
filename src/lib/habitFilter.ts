import { isArchived } from './archive';
import type { Habit } from './types';

export type HabitView = 'active' | 'archived';
export interface HabitFilter {
  query: string;
  /** '' means all categories; otherwise an exact category name. */
  category: string;
  view: HabitView;
}

const matches = (habit: Habit, query: string): boolean => {
  if (!query) return true;
  return [habit.name, habit.category, habit.intention].some((field) => field.toLowerCase().includes(query));
};

/** Plain substring matching (never a RegExp), so "(5k" or ".*" are just text. */
export function filterHabits(habits: Habit[], filter: HabitFilter): Habit[] {
  const query = filter.query.trim().toLowerCase();
  return habits.filter((habit) =>
    (filter.view === 'archived' ? isArchived(habit) : !isArchived(habit))
    && (filter.category === '' || habit.category === filter.category)
    && matches(habit, query));
}

export function countByView(habits: Habit[]): { active: number; archived: number } {
  const archived = habits.filter(isArchived).length;
  return { active: habits.length - archived, archived };
}

/**
 * Reordering assigns order numbers 0..n within a category. With a filter on,
 * hidden habits would keep their old numbers and collide, so reordering is only
 * offered on the full, active list.
 */
export function canReorder(filter: HabitFilter): boolean {
  return filter.view === 'active' && filter.query.trim() === '' && filter.category === '';
}
