import { db, ensureDb } from './db';
import { FEELINGS, FLOWS, type CycleDay, type Flow } from './cycle';
import { isValidDateKey } from './dates';

/**
 * Storage for the opt-in cycle log (cycle tracker spec). Device-private: no
 * tombstones, no sync stamp, never exported. Every write is validated here,
 * at the boundary, so the table only ever holds rows the logic understands.
 */

export interface CycleDayInput {
  date: string;
  flow?: Flow | null;
  mood?: number | null;
  tags?: string[] | null;
}

export async function listCycleDays(): Promise<CycleDay[]> {
  await ensureDb();
  return db.cycleDays.orderBy('date').toArray();
}

export async function getCycleDay(date: string): Promise<CycleDay | undefined> {
  await ensureDb();
  return db.cycleDays.get(date);
}

export async function countCycleDays(): Promise<number> {
  await ensureDb();
  return db.cycleDays.count();
}

/** Builds the row to store, or null when nothing is left; throws on any invalid value. */
function normalize(input: CycleDayInput, today: string, updatedAt: number): CycleDay | null {
  if (!isValidDateKey(input.date)) throw new Error('That date is not valid.');
  if (input.date > today) throw new Error("You can't log a day that hasn't happened yet.");
  if (input.flow != null && !(FLOWS as readonly string[]).includes(input.flow)) throw new Error('Unknown period flow.');
  if (input.mood != null && !(Number.isInteger(input.mood) && input.mood >= 1 && input.mood <= 5)) {
    throw new Error('Mood must be 1 to 5.');
  }
  const given = input.tags ?? [];
  if (!Array.isArray(given) || given.some((t) => !(FEELINGS as readonly string[]).includes(t))) {
    throw new Error('Unknown feeling.');
  }
  const tags = FEELINGS.filter((f) => given.includes(f));
  const row: CycleDay = { date: input.date, updatedAt };
  if (input.flow != null) row.flow = input.flow;
  if (input.mood != null) row.mood = input.mood;
  if (tags.length) row.tags = [...tags];
  return row.flow || row.mood || row.tags ? row : null;
}

/**
 * Saves one day (or deletes it when everything is cleared). Returns the row
 * before and after, which is exactly what Undo needs.
 */
export async function saveCycleDay(
  input: CycleDayInput, today: string,
): Promise<{ before: CycleDay | null; after: CycleDay | null }> {
  await ensureDb();
  return db.transaction('rw', db.cycleDays, async () => {
    const before = (await db.cycleDays.get(input.date)) ?? null;
    // Strictly newer than the stored row, so Undo can always tell writes apart.
    const updatedAt = Math.max(Date.now(), (before?.updatedAt ?? 0) + 1);
    const after = normalize(input, today, updatedAt);
    if (after) await db.cycleDays.put(after);
    else if (before) await db.cycleDays.delete(input.date);
    return { before, after };
  });
}

/**
 * Puts `before` back (or removes the day if it did not exist), but only if the
 * day is still exactly what `after` wrote. Never overwrites a newer change.
 */
export async function undoCycleDay(date: string, before: CycleDay | null, after: CycleDay | null): Promise<boolean> {
  await ensureDb();
  return db.transaction('rw', db.cycleDays, async () => {
    const current = (await db.cycleDays.get(date)) ?? null;
    const unchanged = after === null ? current === null : current?.updatedAt === after.updatedAt;
    if (!unchanged) return false;
    if (before) await db.cycleDays.put(before);
    else await db.cycleDays.delete(date);
    return true;
  });
}

export async function deleteCycleLog(): Promise<void> {
  await ensureDb();
  await db.cycleDays.clear();
}
