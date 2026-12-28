'use client';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import { fromKey, todayKey } from '@/lib/dates';

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** `October 3`, unpadded (Calendar spec R5 aria-label examples). */
export const labelDate = (key: string) => `${MONTHS[Number(key.slice(5, 7)) - 1]} ${Number(key.slice(8, 10))}`;

export type Cursor = { y: number; m: number };          // m is 0-based

/** Previous / month name / next, and Today. Shared by the Month and Cycle views. */
export function MonthNav({ cursor, setCursor, mounted }: {
  cursor: Cursor; setCursor: Dispatch<SetStateAction<Cursor>>; mounted: boolean;
}) {
  const step = (n: number) =>
    setCursor(({ y, m }) => { const d = new Date(y, m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const goToday = () => { const t = fromKey(todayKey()); setCursor({ y: t.getFullYear(), m: t.getMonth() }); };
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <div className="flex items-center gap-1">
        <button type="button" aria-label="Previous month" onClick={() => step(-1)}
                className="grid h-10 w-10 place-items-center rounded-full hover:bg-[var(--color-muted)]">
          <ChevronLeft size={18} aria-hidden />
        </button>
        <p className="min-w-36 text-center text-sm font-bold">
          {mounted ? `${MONTHS[cursor.m]} ${cursor.y}` : <span className="skeleton inline-block h-5 w-28" />}
        </p>
        <button type="button" aria-label="Next month" onClick={() => step(1)}
                className="grid h-10 w-10 place-items-center rounded-full hover:bg-[var(--color-muted)]">
          <ChevronRight size={18} aria-hidden />
        </button>
      </div>
      <button type="button" onClick={goToday}
              className="min-h-10 rounded-full px-3 py-2 text-sm font-semibold text-[var(--color-accent-ink)] hover:bg-[var(--color-muted)]">
        Today
      </button>
    </div>
  );
}

/** Monday-first weekday headers (Calendar spec R5). */
export function WeekdayHeader() {
  return (
    <div aria-hidden className="grid grid-cols-7 justify-items-center pb-1 text-center text-xs font-semibold text-[var(--color-subtle)]">
      {WEEKDAYS.map((d) => (
        <span key={d} className="flex h-8 w-11 items-center justify-center">{d}</span>
      ))}
    </div>
  );
}
