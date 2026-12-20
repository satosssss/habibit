import { isValidDateKey } from './dates';
import type { Habit, Pause } from './types';

/**
 * Archiving is stored as pause periods, never as a flag. Restoring a flag would
 * make every day the habit sat archived count as scheduled-and-missed, silently
 * lowering rates and breaking streaks. A pause is half-open: [from, to). An open
 * last pause (no `to`) means the habit is archived right now.
 */
const MAX_PAUSES = 100;

export function isPausedOn(habit: Habit, date: string): boolean {
  const pauses = habit.pauses;
  if (!pauses || pauses.length === 0) return false;
  return pauses.some((pause) => pause.from <= date && (pause.to === undefined || date < pause.to));
}

export function isArchived(habit: Habit): boolean {
  const pauses = habit.pauses;
  return !!pauses && pauses.length > 0 && pauses[pauses.length - 1].to === undefined;
}

/** Opens a pause starting today. Archiving an archived habit changes nothing. */
export function archivedHabit(habit: Habit, today: string): Habit {
  if (isArchived(habit)) return habit;
  return { ...habit, pauses: [...(habit.pauses ?? []), { from: today }] };
}

/**
 * Closes the open pause today. Archive then restore on the same day leaves no
 * pause at all (an empty pause would be noise). Restoring a habit that is not
 * archived changes nothing.
 */
export function restoredHabit(habit: Habit, today: string): Habit {
  if (!isArchived(habit)) return habit;
  const pauses = habit.pauses!.slice(0, -1);
  const open = habit.pauses![habit.pauses!.length - 1];
  const next: Pause[] = open.from >= today ? pauses : [...pauses, { from: open.from, to: today }];
  const { pauses: _drop, ...rest } = habit;
  void _drop;
  return next.length > 0 ? { ...rest, pauses: next } : rest;
}

/**
 * Import repair: keeps what is usable and drops the rest, never rejecting the
 * file (the same rule as every optional habit field). Result is sorted, has no
 * empty or backwards pause, never overlaps, has at most one open pause (the
 * latest), and is capped so a hostile file cannot bloat a habit.
 */
export function normalizePauses(value: unknown): Pause[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const valid: Pause[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as Record<string, unknown>;
    if (typeof raw.from !== 'string' || !isValidDateKey(raw.from)) continue;
    const to = typeof raw.to === 'string' && isValidDateKey(raw.to) ? raw.to : undefined;
    if (to !== undefined && to <= raw.from) continue;     // empty or backwards: drop it
    valid.push(to === undefined ? { from: raw.from } : { from: raw.from, to });
  }
  if (valid.length === 0) return undefined;
  valid.sort((a, b) => a.from.localeCompare(b.from));
  const out: Pause[] = [];
  for (const pause of valid) {
    const previous = out[out.length - 1];
    if (previous && (previous.to === undefined || previous.to > pause.from)) {
      // The earlier pause is still running when this one starts: end it here.
      if (previous.from === pause.from) continue;
      previous.to = pause.from;
    }
    out.push({ ...pause });
  }
  return out.slice(-MAX_PAUSES);
}
