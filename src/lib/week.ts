import { addDays, formatShort, fromKey, mondayOf } from './dates';
import { buildDayStats, completionRate, isCompleted, isScheduled, sumCompletions } from './stats';
import type { Entry, Habit } from './types';

/** Monday of the week containing `date` (the calendar is Monday-first). */
export const weekStart = (date: string): string => mondayOf(date);

/** The seven date keys of the week starting at `start`, Monday first. */
export function weekDays(start: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));      // calendar-day arithmetic: DST-safe
}

/** `Apr 27 – May 3, 2026`, or both years when the week spans New Year. */
export function weekRangeLabel(start: string): string {
  const end = addDays(start, 6);
  const [y1, y2] = [fromKey(start).getFullYear(), fromKey(end).getFullYear()];
  return y1 === y2
    ? `${formatShort(start)} – ${formatShort(end)}, ${y1}`
    : `${formatShort(start)}, ${y1} – ${formatShort(end)}, ${y2}`;
}

export type CellState = 'future' | 'off' | 'done' | 'partial' | 'open';

/**
 * What one day of one habit looks like in the grid.
 *  future   the day has not happened: locked
 *  off      not scheduled (weekday, before it existed, or paused) and nothing done
 *  done     completed (an off-schedule completion is a bonus and stays togglable)
 *  partial  quantity or timer progress short of the target
 *  open     scheduled and not done
 */
export function cellState(habit: Habit, date: string, value: number, today: string): CellState {
  if (date > today) return 'future';
  const done = isCompleted(habit, value);
  if (!isScheduled(habit, date)) return done ? 'done' : 'off';
  if (done) return 'done';
  return habit.type !== 'boolean' && value > 0 ? 'partial' : 'open';
}

/**
 * Rows for a week: habits scheduled at least once that week, or with a
 * completion in it. Sorted like Home (category, then order) so the two screens
 * agree. Past weeks keep a habit that was archived later; future ones do not.
 */
export function weekHabits(habits: Habit[], entries: Entry[], start: string): Habit[] {
  const days = weekDays(start);
  const first = days[0];
  const last = days[6];
  const byId = new Map(habits.map((habit) => [habit.id, habit]));
  const completedThisWeek = new Set(
    entries
      .filter((entry) => {
        const habit = byId.get(entry.habitId);
        return !!habit && entry.date >= first && entry.date <= last && isCompleted(habit, entry.value);
      })
      .map((entry) => entry.habitId),
  );
  return habits
    .filter((habit) => completedThisWeek.has(habit.id) || days.some((day) => isScheduled(habit, day)))
    .sort((a, b) => a.category.localeCompare(b.category) || a.order - b.order || a.name.localeCompare(b.name));
}

export interface WeekSummary {
  rate: { completed: number; scheduled: number; rate: number };
  completions: number;
  bestDay: { date: string; count: number } | null;
  topHabit: { habit: Habit; days: number; scheduled: number } | null;
}

/**
 * The four cards above the grid. Only days that have happened count, so a rate
 * read on Tuesday is not dragged down by the rest of the week.
 */
export function summarizeWeek(habits: Habit[], entries: Entry[], start: string, today: string): WeekSummary {
  const lastDay = addDays(start, 6);
  const to = today < lastDay ? today : lastDay;
  const stats = buildDayStats(habits, entries, { from: start, to });          // empty when the week is in the future
  let bestDay: WeekSummary['bestDay'] = null;
  for (const day of [...stats.values()].sort((a, b) => a.date.localeCompare(b.date))) {
    const count = day.completed + day.bonus;
    if (count > 0 && (bestDay === null || count > bestDay.count)) bestDay = { date: day.date, count };
  }

  const played = weekDays(start).filter((day) => day <= to);
  let topHabit: WeekSummary['topHabit'] = null;
  for (const habit of weekHabits(habits, entries, start)) {
    const days = played.filter((day) => entries.some((entry) =>
      entry.habitId === habit.id && entry.date === day && isCompleted(habit, entry.value))).length;
    const scheduled = played.filter((day) => isScheduled(habit, day)).length;
    if (days > 0 && (topHabit === null || days > topHabit.days)) topHabit = { habit, days, scheduled };
  }
  return { rate: completionRate(stats), completions: sumCompletions(stats), bestDay, topHabit };
}
