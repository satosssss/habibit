import Dexie, { type Table, type Transaction } from 'dexie';
import type { CycleDay } from './cycle';
import type { Challenge, EarnedBadge, Entry, Habit, Profile, SyncKind, Tombstone } from './types';

/** Id of the seed marker row in `entries`; it is not data and never syncs. */
export const SEED_FLAG_ID = '__seed__';

/** Dexie transactions are plain objects; this is the one flag we hang on them. */
type RemoteAwareTransaction = Transaction & { remote?: boolean };
const isRemote = (trans: Transaction | undefined): boolean =>
  Boolean((trans as RemoteAwareTransaction | undefined)?.remote);

/** Structural equality for stored values (JSON-shaped: primitives, arrays, plain objects). */
function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((key) =>
    sameValue((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]));
}

export function tombstoneKey(kind: SyncKind, rowId: string): string {
  return `${kind}:${rowId}`;
}

export class HabibitDexie extends Dexie {
  habits!: Table<Habit, string>;
  entries!: Table<Entry, string>;
  challenges!: Table<Challenge, string>;
  badges!: Table<EarnedBadge, string>;
  profile!: Table<Profile, string>;
  tombstones!: Table<Tombstone, string>;
  cycleDays!: Table<CycleDay, string>;
  constructor(name = 'habibit') {
    super(name);
    this.version(1).stores({
      habits: 'id, name, category, intention, type, order, createdAt',
      entries: 'id, habitId, date, value, timestamp, [habitId+date]',
    });
    // v2 delta (challenges spec §1): additive only — Dexie creates the new
    // store on upgrade and leaves the v1 tables untouched.
    this.version(2).stores({
      challenges: 'id, type, status, [type+status], startedAt',
    });
    // v3 delta (badges spec R3): additive only, same rule as v2.
    this.version(3).stores({
      badges: 'id, earnedAt',
    });
    // v4 delta (accounts spec R2): the profile is a single row keyed by 'me'.
    this.version(4).stores({
      profile: 'id',
    });
    // v5 delta (offline-foundation spec B): a `tombstones` store, plus a
    // `modifiedAt` stamp on every existing row. The stamp is not indexed, so
    // no table's index set changes; it is backfilled from each row's own
    // timestamp, never "now", so a first sync can order old rows correctly.
    this.version(5).stores({
      tombstones: 'key, kind, deletedAt',
    }).upgrade(async (trans) => {
      (trans as RemoteAwareTransaction).remote = true;   // keep the backfilled values
      const backfill = (table: string, at: (row: Record<string, unknown>) => unknown) =>
        trans.table(table).toCollection().modify((row: Record<string, unknown>) => {
          if (typeof row.modifiedAt === 'number') return;
          if (table === 'entries' && row.id === SEED_FLAG_ID) return;
          const value = at(row);
          row.modifiedAt = typeof value === 'number' && Number.isFinite(value) ? value : Date.now();
        });
      await backfill('habits', (r) => r.createdAt);
      await backfill('entries', (r) => r.timestamp);
      await backfill('challenges', (r) => r.resultAt ?? r.startedAt);
      await backfill('badges', (r) => r.earnedAt);
      await backfill('profile', (r) => r.updatedAt);
    });

    // v6 delta (cycle tracker spec): the opt-in cycle log, keyed by date. Additive
    // only. It is device-private: not a sync kind, so it gets no modifiedAt hook
    // and no tombstones, and export/import never touch it.
    this.version(6).stores({
      cycleDays: 'date',
    });
    // Every local write stamps `modifiedAt`. Hooks live on the tables, so no
    // write path (present or future) can forget to. A write made inside
    // `applyRemote` is the exception: it keeps the timestamp the server sent.
    type Stamped = { id?: string; modifiedAt?: number };
    const stamped = [this.habits, this.entries, this.challenges, this.badges, this.profile] as Table<Stamped, string>[];
    for (const table of stamped) {
      const isMarker = (row: { id?: string }) => table.name === 'entries' && row.id === SEED_FLAG_ID;
      table.hook('creating', (_key, row, trans) => {
        if (isMarker(row)) return;
        if (isRemote(trans) && typeof row.modifiedAt === 'number') return;
        row.modifiedAt = Date.now();
      });
      table.hook('updating', (changes, _key, current, trans) => {
        if (isMarker(current)) return;
        if (isRemote(trans)) return;
        // `put` rebuilds the whole object, so a caller that never heard of
        // modifiedAt shows up as "modifiedAt removed", and Dexie reports every
        // array as changed even when its contents are identical. Compare the
        // values themselves: a rewrite that stores the same data is no change.
        const changed = Object.keys(changes).some((path) =>
          path !== 'modifiedAt' && !sameValue((changes as Record<string, unknown>)[path], Dexie.getByKeyPath(current, path)));
        if (!changed) {
          return typeof current.modifiedAt === 'number' ? { modifiedAt: current.modifiedAt } : undefined;
        }
        return { modifiedAt: Date.now() };
      });
    }
  }

  /**
   * Runs `work` in a transaction whose writes keep the `modifiedAt` they carry.
   * Reserved for applying rows that came from the server: stamping those "now"
   * would make every pull look like a fresh local edit and bounce it back.
   */
  applyRemote<T>(tables: Table[], work: () => Promise<T>): Promise<T> {
    return this.transaction('rw', tables, async () => {
      (Dexie.currentTransaction as RemoteAwareTransaction).remote = true;
      return work();
    });
  }
}

/** Live module binding — reassigned by ensureDb() if IndexedDB is unavailable. */
export let db = new HabibitDexie('habibit');

export type DbStatus = 'ok' | 'degraded';
let openPromise: Promise<DbStatus> | null = null;

/**
 * Opens IndexedDB. When it is unavailable (private browsing, locked profile),
 * rewires Dexie onto fake-indexeddb and swaps in a fresh instance so the app
 * stays usable for the session; callers surface `degraded` as a warning banner.
 */
export function ensureDb(): Promise<DbStatus> {
  if (!openPromise) {
    openPromise = (async (): Promise<DbStatus> => {
      try {
        await db.open();
        return 'ok';
      } catch {
        const fake = await import('fake-indexeddb');
        Dexie.dependencies.indexedDB = fake.indexedDB;
        Dexie.dependencies.IDBKeyRange = fake.IDBKeyRange;
        db = new HabibitDexie('habibit');
        try {
          await db.open();
        } catch {
          // still unusable: stay degraded, in-memory Dexie keeps the app running
        }
        return 'degraded';
      }
    })();
  }
  return openPromise;
}

/**
 * Raw wipe for tests and fresh-database simulation: no data AND no tombstones,
 * exactly like a database that was never used. It is not a sync-aware delete;
 * the Reset button and Import record tombstones (see repo.ts).
 */
export async function resetDb(): Promise<void> {
  await ensureDb();
  // One transaction for all clears: a failure between them must not leave
  // 0 habits plus orphaned entries (spec §11/§12 rule out partial applies).
  await db.transaction('rw', [db.habits, db.entries, db.challenges, db.badges, db.profile, db.tombstones, db.cycleDays], async () => {
    await db.cycleDays.clear();
    await db.habits.clear();
    await db.entries.clear();
    await db.challenges.clear();
    await db.badges.clear();
    await db.profile.clear();
    await db.tombstones.clear();
  });
}
