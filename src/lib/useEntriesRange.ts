'use client';
import { useMemo } from 'react';
import { addDays } from './dates';
import { loadRange } from './repo';
import type { Entry } from './types';
import { useLiveQuery } from './useLiveQuery';

/**
 * Entries from `from` through `to`, in date order, kept live.
 *
 * Read as two queries: the days before `to`, and `to` itself. Ticking today's
 * habit changes only `to`, so only that small query re-reads; the long history
 * before it (the part that grows over the years) is read again only when an
 * earlier day is edited. One query over the whole range re-read all of it on
 * every tap: at 5 years of data a tap took ~280 ms instead of ~60 ms.
 */
export function useEntriesRange(from: string, to: string): Entry[] | undefined {
  const before = addDays(to, -1);
  const history = useLiveQuery(
    () => (from <= before ? loadRange(from, before) : Promise.resolve([] as Entry[])),
    [from, before],
  );
  const latest = useLiveQuery(
    () => (from <= to ? loadRange(to, to) : Promise.resolve([] as Entry[])),
    [from, to],
  );
  return useMemo(() => (history && latest ? [...history, ...latest] : undefined), [history, latest]);
}
