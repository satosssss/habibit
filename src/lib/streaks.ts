import { isPausedOn } from './archive';
import { addDays, weekdayIndex } from './dates';
import { isCompleted } from './stats';
import type { Entry, Habit } from './types';

/**
 * Consecutive days with a completion for each habit, walking back from
 * `today`. Off-schedule completions count (spec §6); days with neither a
 * schedule nor a log are skipped (they neither count nor break); a missed
 * scheduled day ends the run; an incomplete `today` never breaks it.
 */
/** A day the habit is due: scheduled that weekday and not paused (spec P2). */
export function dueOn(habit: Habit, date: string): boolean {
  return habit.frequency.includes(weekdayIndex(date)) && !isPausedOn(habit, date);
}

export function habitStreaks(
  habits: Habit[],
  entries: Entry[],
  today: string,
): Record<string, number> {
  const values = new Map(entries.map((e) => [`${e.habitId}|${e.date}`, e.value]));
  const streaks: Record<string, number> = {};

  for (const habit of habits) {
    // A paused day behaves like an unscheduled weekday: it neither counts nor breaks (spec P2).
    const scheduledOn = (date: string) => dueOn(habit, date);
    const completedOn = (date: string) => isCompleted(habit, values.get(`${habit.id}|${date}`) ?? 0);

    let cursor = today;
    let streak = 0;

    // Today only extends the streak; it never breaks it.
    if (completedOn(cursor)) streak = 1;
    cursor = addDays(cursor, -1);

    // Safety bound only: the walk terminates at the first missed due day, so
    // the cap is unreachable for any real history — it exists solely so a
    // never-scheduled habit (frequency: []) can't loop forever. 100 years of
    // days: the guard must never be what truncates a streak (spec §R1).
    for (let guard = 0; guard < 36500; guard++, cursor = addDays(cursor, -1)) {
      if (completedOn(cursor)) { streak++; continue; }   // scheduled or bonus (spec §6)
      if (!scheduledOn(cursor)) continue;                // neither counts nor breaks
      break;                                             // a missed scheduled day ends the run
    }
    streaks[habit.id] = streak;
  }
  return streaks;
}
