import type { exportState } from '@/lib/repo';

/**
 * `modifiedAt` is bookkeeping the db hooks stamp on every write. Tests that
 * compare what was stored (exports, seeds, migrations) care about content, so
 * they compare with the stamp removed. Tests of the stamp itself live in
 * src/lib/syncModel.test.ts.
 */
export function withoutStamp<T extends { modifiedAt?: number }>(row: T): Omit<T, 'modifiedAt'> {
  const copy = { ...row };
  delete copy.modifiedAt;
  return copy;
}

export const withoutStamps = <T extends { modifiedAt?: number }>(rows: T[]) => rows.map(withoutStamp);

type Dump = Awaited<ReturnType<typeof exportState>>;

export function dumpWithoutStamps(dump: Dump) {
  return {
    habits: withoutStamps(dump.habits),
    entries: withoutStamps(dump.entries),
    challenges: withoutStamps(dump.challenges),
    badges: withoutStamps(dump.badges),
    profile: dump.profile ? withoutStamp(dump.profile) : null,
  };
}
