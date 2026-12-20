import { isArchived } from './archive';
import { addDays } from './dates';
import { isCompleted } from './stats';
import { dueOn, habitStreaks } from './streaks';
import type { Entry, Habit } from './types';

export interface HabitSummary {
  current: number;   // consecutive days ending today (0 when archived)
  best: number;      // longest run ever, with the same rules as `current`
  total: number;     // completed days
}

/**
 * Streak, best streak and total completions for one habit. Same rules as
 * habitStreaks: an incomplete today never breaks a run, unscheduled and paused
 * days neither count nor break, a missed scheduled day ends it, and an
 * off-schedule completion still counts.
 */
export function habitSummary(habit: Habit, entries: Entry[], today: string): HabitSummary {
  const done = new Map<string, boolean>();
  let first: string | null = null;
  for (const entry of entries) {
    if (entry.habitId !== habit.id || !entry.date) continue;
    if (!isCompleted(habit, entry.value)) continue;
    done.set(entry.date, true);
    if (first === null || entry.date < first) first = entry.date;
  }
  if (first === null) return { current: 0, best: 0, total: 0 };

  let run = 0;
  let best = 0;
  for (let date = first; date <= today; date = addDays(date, 1)) {
    if (done.has(date)) { run++; if (run > best) best = run; continue; }
    if (date === today) continue;               // today isn't over yet
    if (dueOn(habit, date)) run = 0;            // a missed scheduled day ends the run
  }
  const current = isArchived(habit) ? 0 : habitStreaks([habit], entries, today)[habit.id] ?? 0;
  return { current, best, total: done.size };
}
