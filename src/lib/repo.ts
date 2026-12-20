import { db, ensureDb, resetDb, SEED_FLAG_ID, tombstoneKey } from './db';
import { archivedHabit, isArchived, normalizePauses, restoredHabit } from './archive';
import { badgeSnapshot, earnedBadgeIds } from './badges';
import { challengeOutcome } from './challenges';
import { addDays, toKey } from './dates';
import { ICON_CHOICES } from './icons';
import { emptyProfile, mergeProfile, normalizeProfile, PROFILE_ID, type ProfilePatch } from './profile';
import type { PromptHistory } from './recommendPrompt';
import { allTimeStart } from './stats';
import type {
  Challenge, ChallengeType, EarnedBadge, Entry, Habit, Pause, Profile, RecommendationCache, SyncKind,
} from './types';
import { clampedValue } from './values';

/**
 * Records that rows were deleted on this device (offline-foundation spec B).
 * Must run inside a transaction that includes `db.tombstones`, in the same
 * transaction as the delete, so a row can never vanish without its tombstone.
 */
async function recordDeletes(kind: SyncKind, rowIds: string[], deletedAt = Date.now()): Promise<void> {
  if (rowIds.length === 0) return;
  await db.tombstones.bulkPut(rowIds.map((rowId) => ({
    key: tombstoneKey(kind, rowId), kind, rowId, deletedAt,
  })));
}

interface WipeKeep {
  habits: Set<string>; entries: Set<string>; challenges: Set<string>; badges: Set<string>; profile: boolean;
}

/**
 * Tombstones every real row a wipe is about to erase, except the ids the caller
 * is about to put straight back. The seed marker is not data and is skipped.
 */
async function recordWipe(keep: Partial<WipeKeep> = {}): Promise<void> {
  const deletedAt = Date.now();
  const ids = async (table: { toCollection(): { primaryKeys(): Promise<unknown[]> } }, kept?: Set<string>) =>
    ((await table.toCollection().primaryKeys()) as string[]).filter((id) => id !== SEED_FLAG_ID && !kept?.has(id));
  await recordDeletes('habit', await ids(db.habits, keep.habits), deletedAt);
  await recordDeletes('entry', await ids(db.entries, keep.entries), deletedAt);
  await recordDeletes('challenge', await ids(db.challenges, keep.challenges), deletedAt);
  await recordDeletes('badge', await ids(db.badges, keep.badges), deletedAt);
  if (!keep.profile && (await db.profile.get(PROFILE_ID))) {
    await recordDeletes('profile', [PROFILE_ID], deletedAt);
  }
}

export function newId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `id-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export async function listHabits(): Promise<Habit[]> {
  await ensureDb();
  return db.habits.toArray();
}

export async function countHabits(): Promise<number> {
  await ensureDb();
  return db.habits.count();
}

export async function putHabit(habit: Habit): Promise<Habit> {
  await ensureDb();
  await db.habits.put(habit);
  return habit;
}

/** Bulk write — Dexie's bulkPut runs in one transaction, so a reorder is atomic (R3). */
export async function putHabits(habits: Habit[]): Promise<void> {
  await ensureDb();
  await db.habits.bulkPut(habits);
}

/**
 * Archives or restores a habit (spec P1-P4). Returns whether anything changed, so
 * callers can skip a toast for a no-op. History is never touched.
 */
export async function setHabitArchived(id: string, archived: boolean, today: string): Promise<boolean> {
  await ensureDb();
  return db.transaction('rw', db.habits, async () => {
    const habit = await db.habits.get(id);
    if (!habit) return false;
    const next = archived ? archivedHabit(habit, today) : restoredHabit(habit, today);
    if (next === habit) return false;
    await db.habits.put(next);
    return true;
  });
}
/**
 * Archive Undo: puts a habit's pauses back the way they were before ONE
 * archive or restore, but only while it still holds the pauses that change
 * wrote. Anything else about the habit (a rename in between) is left alone.
 */
export async function restorePauses(
  id: string, expected: Pause[] | undefined, previous: Pause[] | undefined,
): Promise<boolean> {
  await ensureDb();
  return db.transaction('rw', db.habits, async () => {
    const habit = await db.habits.get(id);
    if (!habit || JSON.stringify(habit.pauses ?? null) !== JSON.stringify(expected ?? null)) return false;
    const { pauses: _drop, ...rest } = habit;
    void _drop;
    await db.habits.put(previous && previous.length > 0 ? { ...rest, pauses: previous } : rest);
    return true;
  });
}
export async function deleteHabit(id: string): Promise<void> {
  await ensureDb();
  await db.transaction('rw', db.habits, db.entries, db.tombstones, async () => {
    const existed = Boolean(await db.habits.get(id));
    const entryIds = (await db.entries.where('habitId').equals(id).primaryKeys()) as string[];
    await db.habits.delete(id);
    await db.entries.where('habitId').equals(id).delete();
    const deletedAt = Date.now();
    if (existed) await recordDeletes('habit', [id], deletedAt);
    await recordDeletes('entry', entryIds, deletedAt);
  });
}

export async function loadDay(date: string): Promise<Entry[]> {
  await ensureDb();
  return db.entries.where('date').equals(date).toArray();
}

export async function loadRange(from: string, to: string): Promise<Entry[]> {
  await ensureDb();
  return db.entries.where('date').between(from, to, true, true).toArray();
}

export async function setMany(entries: Entry[]): Promise<void> {
  await ensureDb();
  await db.entries.bulkPut(entries);
}

export async function putEntry(habitId: string, date: string, value: number): Promise<Entry> {
  await ensureDb();
  const habit = await db.habits.get(habitId);
  const safe = Number.isFinite(value) ? Math.max(0, value) : 0;
  const entry: Entry = {
    id: `${habitId}_${date}`,
    habitId,
    date,
    value: habit ? clampedValue(habit, value) : safe,   // orphans: floor only
    timestamp: Date.now(),
  };
  await db.entries.put(entry);
  return entry;
}

/**
 * UI refresh: the Undo pill. Puts an entry back the way it was before ONE
 * change, but only while the entry still holds the value that change wrote
 * (`expected`). If anything else has touched it since, Undo does nothing, so it
 * can never overwrite newer data. `previous === undefined` means there was no
 * entry before, so the entry is removed (with a tombstone) rather than left
 * behind as a recorded zero. Returns whether it restored.
 */
export async function undoEntry(
  habitId: string, date: string, expected: number, previous: number | undefined,
): Promise<boolean> {
  await ensureDb();
  const id = `${habitId}_${date}`;
  return db.transaction('rw', db.habits, db.entries, db.tombstones, async () => {
    const current = await db.entries.get(id);
    if (!current || current.value !== expected) return false;
    if (previous === undefined) {
      await db.entries.delete(id);
      await recordDeletes('entry', [id]);
      return true;
    }
    const habit = await db.habits.get(habitId);
    const safe = Number.isFinite(previous) ? Math.max(0, previous) : 0;
    await db.entries.put({
      ...current,
      value: habit ? clampedValue(habit, safe) : safe,
      timestamp: Date.now(),
    });
    return true;
  });
}
export async function clearAll(): Promise<void> {
  await ensureDb();
  await resetDb();
}

/**
 * Reset-to-empty (reset spec R1): wipe habits + entries and write the seed
 * marker in ONE transaction, so a reload's seedIfEmpty() sees a claimed
 * database and stays empty (I2/I3 — two separate steps would let a crash in
 * between resurrect the demo data on the next boot). Mirrors importState's
 * inline marker write (same row as markSeeded, no ensureDb inside the tx).
 */
export async function resetToEmpty(): Promise<void> {
  await ensureDb();
  await db.transaction('rw', [db.habits, db.entries, db.challenges, db.badges, db.profile, db.tombstones, db.cycleDays], async () => {
    await recordWipe();                     // spec B: erased rows leave tombstones
    await db.cycleDays.clear();             // cycle spec: Reset erases the private cycle log too (no tombstones)
    await db.habits.clear();
    await db.entries.clear();
    await db.challenges.clear();
    await db.badges.clear();
    await db.profile.clear();
    await db.entries.put(seedMarker());
  });
}

/** Removes entries whose habit no longer exists (spec §12). Returns the count removed. */
export async function pruneOrphans(): Promise<number> {
  await ensureDb();
  return db.transaction('rw', db.habits, db.entries, db.tombstones, async () => {
    const ids = new Set((await db.habits.toArray()).map((h) => h.id));
    const orphans = (await db.entries.toArray())
      .filter((e) => e.habitId !== SEED_FLAG_ID && !ids.has(e.habitId));
    if (orphans.length) {
      const orphanIds = orphans.map((e) => e.id);
      await db.entries.bulkDelete(orphanIds);
      await recordDeletes('entry', orphanIds);
    }
    return orphans.length;
  });
}

const seedMarker = (): Entry => ({ id: SEED_FLAG_ID, habitId: SEED_FLAG_ID, date: '', value: 1, timestamp: 0 });

/**
 * Seed marker row — spec §4.2/§11's seed marker: lives in `entries` with
 * `id = '__seed__'` and `date: ''`; it is not a real entry, so reads, stats,
 * and exportState skip it, while clearAll() clears it (raw wipe that simulates
 * a fresh database; the Reset button uses resetToEmpty, which re-claims it).
 * It survives habit deletion so deleting everything never resurrects seed data.
 */
export async function hasSeeded(): Promise<boolean> {
  await ensureDb();
  return !!(await db.entries.get(SEED_FLAG_ID));
}

export async function markSeeded(): Promise<void> {
  await ensureDb();
  await db.entries.put(seedMarker());
}

export async function exportState(): Promise<{
  habits: Habit[]; entries: Entry[]; challenges: Challenge[]; badges: EarnedBadge[];
  profile: Profile | null;
}> {
  await ensureDb();
  return {
    habits: (await db.habits.toArray()).filter((h) => h.id !== SEED_FLAG_ID),
    entries: (await db.entries.toArray()).filter(
      (e) => e.id !== SEED_FLAG_ID && e.habitId !== SEED_FLAG_ID,
    ),
    challenges: await db.challenges.toArray(),
    badges: await db.badges.toArray(),
    profile: (await db.profile.get(PROFILE_ID)) ?? null,
  };
}

/** Profile spec R2: one row, created on first save from the defaults. */
export async function getProfile(): Promise<Profile | null> {
  await ensureDb();
  return (await db.profile.get(PROFILE_ID)) ?? null;
}

/**
 * Merges a patch over the stored profile (or the defaults) and stamps
 * `updatedAt`. Answers that changed clear the recommendation cache in the same
 * transaction, so the home screen can never show suggestions for an old profile.
 */
export async function saveProfile(patch: ProfilePatch, now = Date.now()): Promise<Profile> {
  await ensureDb();
  return db.transaction('rw', db.profile, async () => {
    const base = (await db.profile.get(PROFILE_ID)) ?? emptyProfile(now);
    const next = mergeProfile(base, patch, now);
    await db.profile.put(next);
    return next;
  });
}

/**
 * Optional sign-in spec O4: a profile created before anyone signed in has no
 * account email. The first account to sign in on this device claims it. Only
 * `accountEmail` changes; `updatedAt` (the answers' clock) and the suggestion
 * cache are untouched. Returns whether it claimed.
 */
export async function claimAccountEmail(email: string): Promise<boolean> {
  const clean = email.trim();
  if (!clean) return false;
  await ensureDb();
  return db.transaction('rw', db.profile, async () => {
    const profile = await db.profile.get(PROFILE_ID);
    if (!profile || profile.accountEmail) return false;
    await db.profile.update(PROFILE_ID, { accountEmail: clean });
    return true;
  });
}
export async function clearProfile(): Promise<void> {
  await ensureDb();
  await db.transaction('rw', db.profile, db.tombstones, async () => {
    const existed = Boolean(await db.profile.get(PROFILE_ID));
    await db.profile.delete(PROFILE_ID);
    if (existed) await recordDeletes('profile', [PROFILE_ID]);
  });
}

/** Stores a fresh suggestion set without touching the answers or `updatedAt`. */
export async function putRecommendations(cache: RecommendationCache): Promise<void> {
  await ensureDb();
  await db.profile.update(PROFILE_ID, { recommendations: cache });
}

export async function latestEntryDate(): Promise<string | null> {
  await ensureDb();
  const last = await db.entries.orderBy('date').last();
  if (!last || last.id === SEED_FLAG_ID || !last.date) return null;
  return last.date;
}

/**
 * The history half of the recommendation prompt (spec R5): counts and habit
 * names only, from the last 14 days. `ratePct` is over recorded slots rather
 * than scheduled days, so "no data" can never masquerade as a 0% week.
 */
export async function recommendationHistory(today = toKey(new Date()), days = 14): Promise<PromptHistory> {
  await ensureDb();
  const from = addDays(today, -(days - 1));
  const [habits, entries] = await Promise.all([
    listHabits(),
    loadRange(from, today),
  ]);
  const completions = entries.filter((entry) => entry.value > 0).length;
  return {
    activeDays: new Set(entries.map((entry) => entry.date)).size,
    completions,
    ratePct: entries.length ? Math.round((completions / entries.length) * 100) : 0,
    habitNames: habits.filter((habit) => !isArchived(habit)).map((habit) => habit.name).slice(0, 10),
  };
}

const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const VALUES_MESSAGE = "That file contains values we can't import.";

/** Fields a payload must carry at all — anything else is a structural reject (R6). */
function isHabitShape(x: unknown): boolean {
  if (!x || typeof x !== 'object') return false;
  const h = x as Record<string, unknown>;
  return (
    typeof h.id === 'string' && typeof h.name === 'string' &&
    typeof h.category === 'string' && typeof h.intention === 'string' &&
    (h.type === 'boolean' || h.type === 'quantity' || h.type === 'timer') &&
    typeof h.target === 'number' && Number.isFinite(h.target) &&
    typeof h.unit === 'string' && Array.isArray(h.frequency) &&
    typeof h.order === 'number' && typeof h.createdAt === 'number'
  );
}

function isEntryShape(x: unknown): boolean {
  if (!x || typeof x !== 'object') return false;
  const e = x as Record<string, unknown>;
  // `value` is deliberately absent: R6.2 repairs it (finite ≥ 0 → clamp, else 0),
  // never rejects — only habit-level structural failures reject the file.
  return (
    typeof e.id === 'string' && typeof e.habitId === 'string' &&
    typeof e.date === 'string' && typeof e.timestamp === 'number'
  );
}

const isChallengeShape = (x: unknown): boolean => {
  if (!x || typeof x !== 'object') return false;
  const c = x as Record<string, unknown>;
  return (
    typeof c.id === 'string' &&
    (c.type === 'streak7' || c.type === 'weekend' || c.type === 'category7') &&
    (c.status === 'active' || c.status === 'won' || c.status === 'failed' || c.status === 'abandoned') &&
    typeof c.scopeLabel === 'string' &&
    typeof c.startedAt === 'number' && Number.isFinite(c.startedAt) &&
    (c.habitId === undefined || typeof c.habitId === 'string') &&
    (c.category === undefined || typeof c.category === 'string') &&
    (c.resultAt === undefined || typeof c.resultAt === 'number')
  );
};

/** Badges spec R7: id string + finite earnedAt. Unknown catalog ids stay allowed. */
function isBadgeShape(x: unknown): boolean {
  if (!x || typeof x !== 'object') return false;
  const b = x as Record<string, unknown>;
  return typeof b.id === 'string' && typeof b.earnedAt === 'number' && Number.isFinite(b.earnedAt);
}

const isWeekday = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 6;

// Add-habit design: detail fields repair to absent, never reject (isWeekday style).
const isDifficulty = (v: unknown): v is Habit['difficulty'] =>
  v === 'easy' || v === 'medium' || v === 'hard';
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Repair what is unambiguous; null = structurally unusable → reject the file. */
function repairHabit(x: Record<string, unknown>): Habit | null {
  const frequency = [...new Set((x.frequency as unknown[]).filter(isWeekday))]
    .sort((a, b) => a - b);
  if (frequency.length === 0) return null;               // no usable weekday
  const type = x.type as Habit['type'];
  const target =
    type === 'boolean' ? 1
    : type === 'timer' ? Math.max(60, Math.round(x.target as number))
    : Math.max(1, Math.round(x.target as number));
  return {
    id: x.id as string,
    name: (x.name as string).trim() || 'Untitled habit',
    icon: typeof x.icon === 'string' && (ICON_CHOICES as string[]).includes(x.icon) ? x.icon : 'target',
    color: typeof x.color === 'string' && HEX_COLOR.test(x.color) ? x.color : '#6366f1',
    category: (x.category as string).trim() || 'Other',
    intention: (x.intention as string).trim() || 'Other',
    type,
    target,
    unit: x.unit as string,
    frequency,
    order: x.order as number,
    createdAt: x.createdAt as number,
    ...(isDifficulty(x.difficulty) ? { difficulty: x.difficulty } : {}),
    ...(typeof x.reminderTime === 'string' && TIME_PATTERN.test(x.reminderTime)
      ? { reminderTime: x.reminderTime } : {}),
    ...(normalizePauses(x.pauses) ? { pauses: normalizePauses(x.pauses) } : {}),   // archive history (spec P5)
  };
}

/** Validates fully before writing anything, so a bad file never half-applies. */
export async function importState(data: unknown): Promise<void> {
  const payload = data as {
    habits?: unknown; entries?: unknown; challenges?: unknown; badges?: unknown; profile?: unknown;
  } | null;
  if (!payload || !Array.isArray(payload.habits) || !Array.isArray(payload.entries)) {
    throw new Error("That file isn't a Habibit export.");                     // payload shape
  }
  if (!payload.habits.every(isHabitShape)) throw new Error(VALUES_MESSAGE);   // habit-level (decision 7)
  if (!payload.entries.every(isEntryShape)) {
    throw new Error("That file isn't a Habibit export.");                     // entry-row shape (half-bad pin)
  }
  if (payload.challenges !== undefined && !Array.isArray(payload.challenges)) {
    throw new Error("That file isn't a Habibit export.");
  }
  if (payload.challenges !== undefined && !(payload.challenges as unknown[]).every(isChallengeShape)) {
    throw new Error(VALUES_MESSAGE);
  }
  // Badges spec R7: optional, so every pre-badge export stays importable.
  if (payload.badges !== undefined && !Array.isArray(payload.badges)) {
    throw new Error("That file isn't a Habibit export.");
  }
  if (payload.badges !== undefined && !(payload.badges as unknown[]).every(isBadgeShape)) {
    throw new Error(VALUES_MESSAGE);
  }
  await ensureDb();

  const habits = (payload.habits as Record<string, unknown>[]).map(repairHabit);
  if (habits.some((h) => h === null)) throw new Error(VALUES_MESSAGE);
  const byId = new Map((habits as Habit[]).map((h) => [h.id, h]));
  const entries = (payload.entries as Entry[]).map((e) => {
    const habit = byId.get(e.habitId);
    const safe = Number.isFinite(e.value) ? Math.max(0, e.value) : 0;
    return { ...e, value: habit ? clampedValue(habit, safe) : safe };
  });

  // Profile spec R2: pre-profile exports simply import without one.
  const profile = normalizeProfile(payload.profile);
  await db.transaction('rw', [db.habits, db.entries, db.challenges, db.badges, db.profile, db.tombstones], async () => {
    // Spec B: whatever the file does not bring back is a deletion, so record it
    // first (rows the file re-creates are not deletions).
    await recordWipe({
      habits: new Set((habits as Habit[]).map((h) => h.id)),
      entries: new Set(entries.map((e) => e.id)),
      challenges: new Set(((payload.challenges as Challenge[] | undefined) ?? []).map((c) => c.id)),
      badges: new Set(((payload.badges as EarnedBadge[] | undefined) ?? []).map((b) => b.id)),
      profile: Boolean(profile),
    });
    await db.habits.clear();
    await db.entries.clear();
    await db.challenges.clear();                                  // import replaces the world
    await db.badges.clear();                                      // ...including earned badges
    await db.profile.clear();                                     // ...and the profile (R2)
    await db.habits.bulkPut(habits as Habit[]);
    await db.entries.bulkPut(entries);
    if (payload.challenges !== undefined) {
      await db.challenges.bulkPut(payload.challenges as Challenge[]);
    }
    if (payload.badges !== undefined) {
      await db.badges.bulkPut(payload.badges as EarnedBadge[]);
    }
    if (profile) await db.profile.put(profile);
    // §11: the clear above also wiped the `__seed__` marker, so a non-empty
    // payload must claim it here — otherwise import → delete-all → reload
    // would resurrect the seed data. An empty payload stays marker-less =
    // spec-blessed fresh install that re-seeds on next load. Written inline
    // (same row as markSeeded) to avoid ensureDb() inside the transaction.
    if ((habits as Habit[]).length > 0) await db.entries.put(seedMarker());
  });
}

/**
 * One-time boot pass (spec R1 §2.3): rewrite any stored value outside
 * [0, target] left behind by pre-cap versions or old exports. The `__seed__`
 * marker is not a real entry and is skipped; orphan entries only floor at 0
 * (pruneOrphans removes them). Returns how many rows were fixed; idempotent.
 */
export async function clampLegacyEntries(): Promise<number> {
  await ensureDb();
  const habits = await db.habits.toArray();
  const byId = new Map(habits.map((h) => [h.id, h]));
  const updates: Entry[] = [];
  for (const e of await db.entries.toArray()) {
    if (e.id === SEED_FLAG_ID) continue;
    const habit = byId.get(e.habitId);
    const next = habit
      ? clampedValue(habit, e.value)
      : (Number.isFinite(e.value) ? Math.max(0, e.value) : 0);
    if (next !== e.value) updates.push({ ...e, value: next });
  }
  if (updates.length) await db.entries.bulkPut(updates);
  return updates.length;
}

export const MAX_ACTIVE_CHALLENGES = 3;

export async function listChallenges(): Promise<Challenge[]> {
  await ensureDb();
  return db.challenges.toArray();
}

export async function activeChallenges(): Promise<Challenge[]> {
  await ensureDb();
  return db.challenges.where('status').equals('active').toArray();
}

export async function putChallenge(c: Challenge): Promise<Challenge> {
  await ensureDb();
  await db.challenges.put(c);
  return c;
}

/**
 * Join a challenge (challenges spec Q4): one active per type — a same-type
 * active instance is replaced with `abandoned`; at most MAX_ACTIVE_CHALLENGES
 * concurrent actives. All checks and writes run in one transaction.
 */
export async function joinChallenge(input: {
  type: ChallengeType; habitId?: string; category?: string; scopeLabel: string;
}): Promise<Challenge> {
  await ensureDb();
  return db.transaction('rw', db.challenges, async () => {
    const active = await db.challenges.where('status').equals('active').toArray();
    const sameType = active.filter((c) => c.type === input.type);
    if (sameType.length === 0 && active.length >= MAX_ACTIVE_CHALLENGES) {
      throw new Error('You can hold up to 3 active challenges at once.');
    }
    const now = Date.now();
    if (sameType.length) {
      await db.challenges.bulkPut(
        sameType.map((c) => ({ ...c, status: 'abandoned' as const, resultAt: now })),
      );
    }
    const challenge: Challenge = {
      id: newId(),
      type: input.type,
      ...(input.habitId ? { habitId: input.habitId } : {}),
      ...(input.category ? { category: input.category } : {}),
      scopeLabel: input.scopeLabel,
      status: 'active',
      startedAt: now,
    };
    await db.challenges.put(challenge);
    return challenge;
  });
}

/**
 * Evaluate every ACTIVE challenge once and persist transitions (challenges
 * spec §2): won/failed from the pure rule engine, plus the boot orphan pass
 * (habit/category gone → abandoned). The whole pass runs in one read-write
 * transaction with a live per-row recheck, so a row that turned terminal (or
 * vanished) between the snapshot and the write is never overwritten. Returns
 * only the challenges that changed (and were persisted) this call — callers
 * celebrate a returned `won` exactly once, since a terminal challenge is
 * never evaluated again.
 */
export async function evaluateChallenges(now = Date.now()): Promise<Challenge[]> {
  await ensureDb();
  const active = await db.challenges.where('status').equals('active').toArray();
  if (active.length === 0) return [];
  const habits = await db.habits.toArray();
  const today = toKey(new Date(now));
  // Entries from the earliest habit start (allTimeStart — the same window
  // Home loads) so pre-join streak history counts per G2; the join-day fail
  // window lives inside challengeOutcome and is unaffected. The anti-instant-
  // win guard is entry.timestamp >= startedAt, inside the pure engine.
  const from = allTimeStart(habits);
  const entries = (await db.entries.where('date').between(from, today, true, true).toArray())
    .filter((e) => e.id !== SEED_FLAG_ID);
  const habitIds = new Set(habits.map((h) => h.id));
  const categories = new Set(habits.map((h) => h.category));

  const changed: Challenge[] = [];
  await db.transaction('rw', db.challenges, async () => {
    for (const c of active) {
      // Live recheck before every write: another tab/writer may have closed
      // (or deleted) this row since the snapshot read above — never overwrite
      // a status that is no longer `active` (terminal statuses never return).
      const live = await db.challenges.get(c.id);
      if (!live || live.status !== 'active') continue;
      const orphaned =
        (live.type === 'streak7' && (!live.habitId || !habitIds.has(live.habitId))) ||
        (live.type === 'category7' && (!live.category || !categories.has(live.category)));
      const next: Challenge['status'] | null = orphaned
        ? 'abandoned'
        : (() => {
            const outcome = challengeOutcome(live, habits, entries, today);
            return outcome === 'active' ? null : outcome;
          })();
      if (next) {
        const updated: Challenge = { ...live, status: next, resultAt: now };
        await db.challenges.put(updated);
        changed.push(updated);
      }
    }
  });
  return changed;
}

export async function listBadges(): Promise<EarnedBadge[]> {
  await ensureDb();
  return db.badges.toArray();
}

/**
 * Badges spec R3: award every badge whose threshold is met, exactly once.
 * Insert-only — a badge is never updated or removed, so breaking a streak
 * cannot un-earn it. Reads and writes share one transaction, and an existing
 * id is skipped (not rewritten), keeping earnedAt stable across calls.
 * Returns only the rows inserted by THIS call, so callers celebrate once.
 */
export async function evaluateBadges(now = Date.now()): Promise<EarnedBadge[]> {
  await ensureDb();
  return db.transaction('rw', db.habits, db.entries, db.challenges, db.badges, async () => {
    const habits = await db.habits.toArray();
    const challenges = await db.challenges.toArray();
    const today = toKey(new Date(now));
    const entries = habits.length === 0
      ? []
      : (await db.entries.where('date').between(allTimeStart(habits), today, true, true).toArray())
          .filter((e) => e.id !== SEED_FLAG_ID);
    const eligible = earnedBadgeIds(badgeSnapshot({ habits, entries, challenges, today }));
    const existing = new Set((await db.badges.toArray()).map((b) => b.id));
    const inserted: EarnedBadge[] = eligible
      .filter((id) => !existing.has(id))
      .map((id) => ({ id, earnedAt: now }));
    if (inserted.length) await db.badges.bulkAdd(inserted);
    return inserted;
  });
}
