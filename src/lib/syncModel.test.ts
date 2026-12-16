import Dexie, { type Table } from 'dexie';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HabibitDexie, db } from './db';
import {
  clearAll, clearProfile, deleteHabit, exportState, importState, markSeeded, putEntry, putHabit,
  putChallenge, pruneOrphans, resetToEmpty, saveProfile, setMany,
} from './repo';
import type { Challenge, EarnedBadge, Entry, Habit, Profile } from './types';

/**
 * Offline-foundation spec B: every row carries `modifiedAt` (stamped by table
 * hooks, so no write path can forget it) and every deletion leaves a tombstone,
 * which is what a later sync needs to tell "deleted here" from "never seen".
 */
const habit = (over: Partial<Habit> = {}): Habit => ({
  id: 'h1', name: 'Read', icon: 'target', color: '#6366f1',
  category: 'Morning', intention: 'Do Hard Things', type: 'boolean',
  target: 1, unit: '', frequency: [0, 1, 2, 3, 4, 5, 6], order: 0,
  createdAt: Date.parse('2026-09-01T08:00:00'), ...over,
});
const entry = (over: Partial<Entry> = {}): Entry => ({
  id: 'h1_2026-09-20', habitId: 'h1', date: '2026-09-20', value: 1,
  timestamp: Date.parse('2026-09-20T12:00:00'), ...over,
});
const challenge = (over: Partial<Challenge> = {}): Challenge => ({
  id: 'c1', type: 'weekend', scopeLabel: 'Weekend', status: 'active',
  startedAt: Date.parse('2026-09-19T08:00:00'), ...over,
});

let now = 1_000_000;
beforeEach(async () => {
  now = 1_000_000;
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  await clearAll();
});
afterEach(() => { vi.restoreAllMocks(); });

describe('modifiedAt stamping', () => {
  it('stamps every table on create', async () => {
    await db.habits.put(habit());
    await db.entries.put(entry());
    await db.challenges.put(challenge());
    await db.badges.put({ id: 'streak-3', earnedAt: 5 });
    await saveProfile({ accountEmail: 'a@example.com' }, 7);
    expect((await db.habits.get('h1'))?.modifiedAt).toBe(1_000_000);
    expect((await db.entries.get('h1_2026-09-20'))?.modifiedAt).toBe(1_000_000);
    expect((await db.challenges.get('c1'))?.modifiedAt).toBe(1_000_000);
    expect((await db.badges.get('streak-3'))?.modifiedAt).toBe(1_000_000);
    expect((await db.profile.get('me'))?.modifiedAt).toBe(1_000_000);
  });

  it('stamps bulkPut and bulkAdd', async () => {
    await db.habits.bulkPut([habit({ id: 'a' }), habit({ id: 'b' })]);
    await db.badges.bulkAdd([{ id: 'x', earnedAt: 1 }, { id: 'y', earnedAt: 2 }]);
    expect((await db.habits.toArray()).map((h) => h.modifiedAt)).toEqual([1_000_000, 1_000_000]);
    expect((await db.badges.toArray()).map((b) => b.modifiedAt)).toEqual([1_000_000, 1_000_000]);
  });

  it('a local write ignores any modifiedAt the caller supplies', async () => {
    await db.habits.put(habit({ modifiedAt: 5 }));
    expect((await db.habits.get('h1'))?.modifiedAt).toBe(1_000_000);
  });

  it('bumps on a real change through put, bulkPut and update', async () => {
    await putHabit(habit());
    now = 2_000_000;
    await putHabit(habit({ name: 'Read more' }));
    expect((await db.habits.get('h1'))?.modifiedAt).toBe(2_000_000);
    now = 3_000_000;
    await db.habits.bulkPut([habit({ name: 'Read most' })]);
    expect((await db.habits.get('h1'))?.modifiedAt).toBe(3_000_000);
    now = 4_000_000;
    await db.habits.update('h1', { order: 9 });
    expect((await db.habits.get('h1'))?.modifiedAt).toBe(4_000_000);
  });

  it('putEntry (which rebuilds the whole row without modifiedAt) still bumps and keeps the stamp', async () => {
    await putHabit(habit());
    await putEntry('h1', '2026-09-20', 1);
    now = 2_000_000;
    await putEntry('h1', '2026-09-20', 0);
    const row = await db.entries.get('h1_2026-09-20');
    expect(row?.value).toBe(0);
    expect(row?.modifiedAt).toBe(2_000_000);
  });

  it('does NOT bump when a write changes nothing, even if the caller omits modifiedAt', async () => {
    await db.habits.put(habit());
    now = 2_000_000;
    await db.habits.put(habit());            // identical content, no modifiedAt on the object
    expect((await db.habits.get('h1'))?.modifiedAt).toBe(1_000_000);
  });

  it('a stale copy carrying an OLDER modifiedAt cannot drag the stamp backwards', async () => {
    await db.habits.put(habit());
    const stale = (await db.habits.get('h1'))!;          // modifiedAt 1_000_000
    now = 2_000_000;
    await db.habits.put({ ...stale, name: 'edited elsewhere' });
    now = 3_000_000;
    await db.habits.put({ ...stale, name: 'edited from a stale copy' });
    expect((await db.habits.get('h1'))?.modifiedAt).toBe(3_000_000);
  });

  it('leaves the seed marker unstamped so a sync never treats it as data', async () => {
    await markSeeded();
    await markSeeded();
    expect((await db.entries.get('__seed__'))?.modifiedAt).toBeUndefined();
  });

  it('putRecommendations-style partial updates on the profile also stamp', async () => {
    await saveProfile({ accountEmail: 'a@example.com' }, 7);
    now = 2_000_000;
    await db.profile.update('me', { recommendations: null, skipped: true });
    expect((await db.profile.get('me'))?.modifiedAt).toBe(2_000_000);
    expect((await db.profile.get('me'))?.updatedAt).toBe(7);        // its own meaning is untouched
  });
});

describe('remote writes (what a sync apply will use)', () => {
  it('keeps the modifiedAt the server sent, on create and on update', async () => {
    await db.applyRemote([db.habits], async () => {
      await db.habits.put(habit({ modifiedAt: 500 }));
    });
    expect((await db.habits.get('h1'))?.modifiedAt).toBe(500);
    await db.applyRemote([db.habits], async () => {
      await db.habits.put(habit({ name: 'from server', modifiedAt: 800 }));
    });
    const row = await db.habits.get('h1');
    expect(row?.name).toBe('from server');
    expect(row?.modifiedAt).toBe(800);
  });

  it('only the transaction that asked for it is exempt: a local write right after is stamped now', async () => {
    await db.applyRemote([db.habits], async () => {
      await db.habits.put(habit({ modifiedAt: 500 }));
    });
    now = 2_000_000;
    await db.habits.put(habit({ name: 'local edit', modifiedAt: 500 }));
    expect((await db.habits.get('h1'))?.modifiedAt).toBe(2_000_000);
  });

  it('stamps a remote row that arrives without a modifiedAt rather than leaving it blank', async () => {
    await db.applyRemote([db.habits], async () => { await db.habits.put(habit()); });
    expect((await db.habits.get('h1'))?.modifiedAt).toBe(1_000_000);
  });
});

/** The v4 shape: everything the app had before sync. */
class V4HabibitDexie extends Dexie {
  habits!: Table<Habit, string>;
  entries!: Table<Entry, string>;
  challenges!: Table<Challenge, string>;
  badges!: Table<EarnedBadge, string>;
  profile!: Table<Profile, string>;
  constructor(name: string) {
    super(name);
    this.version(1).stores({
      habits: 'id, name, category, intention, type, order, createdAt',
      entries: 'id, habitId, date, value, timestamp, [habitId+date]',
    });
    this.version(2).stores({ challenges: 'id, type, status, [type+status], startedAt' });
    this.version(3).stores({ badges: 'id, earnedAt' });
    this.version(4).stores({ profile: 'id' });
  }
}

describe('v4 → v5 upgrade', () => {
  const opened: string[] = [];
  afterEach(async () => { for (const name of opened.splice(0)) await Dexie.delete(name); });

  it('backfills modifiedAt from each row’s own timestamp, changes nothing else, skips the seed marker', async () => {
    const name = `habibit-sync-migration-${Date.now()}-${opened.length}`;
    opened.push(name);
    const v4 = new V4HabibitDexie(name);
    await v4.open();
    const h = habit();
    const e = entry();
    const done = challenge({ status: 'won', resultAt: Date.parse('2026-09-21T20:00:00') });
    const open = challenge({ id: 'c2' });
    const profile: Profile = {
      id: 'me', accountEmail: null, identity: { displayName: '', avatarId: 'spark' },
      lifestyle: { wakeTime: '07:00', sleepTime: '23:00', schedule: '', activityLevel: 'moderate', currentHabits: '', timeSinks: '' },
      goals: { items: [''], timeframe: '3 months', why: '' }, challenges: '',
      preferences: { reminderTime: '', tone: 'gentle' }, skipped: false, onboardedAt: 0, updatedAt: 4242,
      recommendations: null,
    };
    await v4.habits.put(h);
    await v4.entries.bulkPut([e, { id: '__seed__', habitId: '__seed__', date: '', value: 1, timestamp: 0 }]);
    await v4.challenges.bulkPut([done, open]);
    await v4.badges.put({ id: 'streak-3', earnedAt: 321 });
    await v4.profile.put(profile);
    v4.close();

    const upgraded = new HabibitDexie(name);
    await upgraded.open();
    expect(await upgraded.habits.get('h1')).toEqual({ ...h, modifiedAt: h.createdAt });
    expect(await upgraded.entries.get(e.id)).toEqual({ ...e, modifiedAt: e.timestamp });
    expect(await upgraded.challenges.get('c1')).toEqual({ ...done, modifiedAt: done.resultAt });
    expect(await upgraded.challenges.get('c2')).toEqual({ ...open, modifiedAt: open.startedAt });
    expect(await upgraded.badges.get('streak-3')).toEqual({ id: 'streak-3', earnedAt: 321, modifiedAt: 321 });
    expect(await upgraded.profile.get('me')).toEqual({ ...profile, modifiedAt: 4242 });
    expect(await upgraded.entries.get('__seed__')).toEqual(
      { id: '__seed__', habitId: '__seed__', date: '', value: 1, timestamp: 0 },
    );
    expect(await upgraded.tombstones.count()).toBe(0);
    expect(upgraded.tombstones.schema.primKey.keyPath).toBe('key');
    upgraded.close();
  });

  it('does not rewrite a row that already has a modifiedAt', async () => {
    const name = `habibit-sync-migration-${Date.now()}-${opened.length}`;
    opened.push(name);
    const seed = new HabibitDexie(name);
    await seed.open();
    await seed.applyRemote([seed.habits], async () => { await seed.habits.put(habit({ modifiedAt: 99 })); });
    seed.close();
    const again = new HabibitDexie(name);
    await again.open();
    expect((await again.habits.get('h1'))?.modifiedAt).toBe(99);
    again.close();
  });
});

describe('tombstones', () => {
  const keys = async () => (await db.tombstones.toArray()).map((t) => t.key).sort();

  it('deleting a habit leaves tombstones for the habit and each of its entries, atomically', async () => {
    await putHabit(habit());
    await putHabit(habit({ id: 'h2', name: 'Other' }));
    await setMany([entry(), entry({ id: 'h1_2026-09-21', date: '2026-09-21' }), entry({ id: 'h2_2026-09-20', habitId: 'h2' })]);
    now = 2_000_000;
    await deleteHabit('h1');
    expect(await keys()).toEqual(['entry:h1_2026-09-20', 'entry:h1_2026-09-21', 'habit:h1']);
    expect((await db.tombstones.get('habit:h1'))).toEqual({
      key: 'habit:h1', kind: 'habit', rowId: 'h1', deletedAt: 2_000_000,
    });
    expect(await db.habits.get('h2')).toBeDefined();
    expect(await db.entries.get('h2_2026-09-20')).toBeDefined();
  });

  it('deleting a habit that does not exist records nothing', async () => {
    await deleteHabit('ghost');
    expect(await keys()).toEqual([]);
  });

  it('pruning orphan entries tombstones them, never the seed marker or live entries', async () => {
    await putHabit(habit());
    await markSeeded();
    await setMany([entry(), entry({ id: 'gone_2026-09-20', habitId: 'gone' })]);
    expect(await pruneOrphans()).toBe(1);
    expect(await keys()).toEqual(['entry:gone_2026-09-20']);
  });

  it('Reset data tombstones every row it erases, but not the seed marker', async () => {
    await putHabit(habit());
    await setMany([entry()]);
    await putChallenge(challenge());
    await db.badges.put({ id: 'streak-3', earnedAt: 1 });
    await saveProfile({ accountEmail: 'a@example.com' }, 7);
    await markSeeded();
    await resetToEmpty();
    expect(await keys()).toEqual([
      'badge:streak-3', 'challenge:c1', 'entry:h1_2026-09-20', 'habit:h1', 'profile:me',
    ]);
    expect(await db.habits.count()).toBe(0);
    expect(await db.entries.get('__seed__')).toBeDefined();
  });

  it('import tombstones only the rows the file does not bring back', async () => {
    await putHabit(habit());
    await putHabit(habit({ id: 'h2', name: 'Dropped' }));
    await setMany([entry(), entry({ id: 'h2_2026-09-20', habitId: 'h2' })]);
    const exported = await exportState();
    const keepOnlyH1 = {
      ...exported,
      habits: exported.habits.filter((h) => h.id === 'h1'),
      entries: exported.entries.filter((e) => e.habitId === 'h1'),
    };
    await importState(keepOnlyH1);
    expect(await keys()).toEqual(['entry:h2_2026-09-20', 'habit:h2']);
    expect(await db.habits.get('h1')).toBeDefined();
  });

  it('import stamps imported rows now, ignoring any modifiedAt inside the file', async () => {
    await importState({
      habits: [{ ...habit(), modifiedAt: 5 }],
      entries: [{ ...entry(), modifiedAt: 5 }],
      challenges: [{ ...challenge(), modifiedAt: 5 }],
      badges: [{ id: 'streak-3', earnedAt: 1, modifiedAt: 5 }],
    });
    expect((await db.habits.get('h1'))?.modifiedAt).toBe(1_000_000);
    expect((await db.entries.get('h1_2026-09-20'))?.modifiedAt).toBe(1_000_000);
    expect((await db.challenges.get('c1'))?.modifiedAt).toBe(1_000_000);
    expect((await db.badges.get('streak-3'))?.modifiedAt).toBe(1_000_000);
  });

  it('a failed import leaves both the data and the tombstones untouched', async () => {
    await putHabit(habit());
    await expect(importState({ habits: [{ nope: true }], entries: [] })).rejects.toThrow();
    expect(await db.habits.get('h1')).toBeDefined();
    expect(await keys()).toEqual([]);
  });

  it('clearing the profile leaves a tombstone', async () => {
    await saveProfile({ accountEmail: 'a@example.com' }, 7);
    await clearProfile();
    expect(await keys()).toEqual(['profile:me']);
  });

  it('the raw test wipe (clearAll) starts from a clean slate: no data, no tombstones', async () => {
    await putHabit(habit());
    await deleteHabit('h1');
    expect((await keys()).length).toBeGreaterThan(0);
    await clearAll();
    expect(await keys()).toEqual([]);
  });

  it('export carries modifiedAt and never the seed marker', async () => {
    await putHabit(habit());
    await markSeeded();
    const out = await exportState();
    expect(out.habits[0].modifiedAt).toBe(1_000_000);
    expect(out.entries.find((e) => e.id === '__seed__')).toBeUndefined();
  });
});
