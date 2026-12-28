'use client';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { addDays, formatShort, formatWeekday, fromKey, toKey, todayKey } from '@/lib/dates';
import { writeHabitValue } from '@/lib/habitWrite';
import { listHabits, loadRange } from '@/lib/repo';
import { useLiveQuery } from '@/lib/useLiveQuery';
import { toggleValue } from '@/lib/values';
import {
  cellState, summarizeWeek, weekDays, weekHabits, weekRangeLabel, weekStart, type CellState,
} from '@/lib/week';
import type { Habit } from '@/lib/types';
import { nameIcon } from '@/lib/icons';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
// One shared two-column shape for the header and every row on wide screens;
// on phones the name sits above its seven days.
const ROW = 'grid gap-2 md:grid-cols-[minmax(0,13rem)_1fr] md:items-center';
const CELLS = 'grid grid-cols-7 gap-1 sm:gap-1.5';
const CELL = 'grid h-11 w-full max-w-12 place-items-center justify-self-center rounded-xl';

function stateText(habit: Habit, state: CellState, value: number): string {
  switch (state) {
    case 'done': return 'done';
    case 'open': return 'not done';
    case 'off': return 'not scheduled';
    case 'future': return 'upcoming';
    case 'partial': return habit.type === 'timer'
      ? `${Math.round(value / 60)} of ${Math.round(habit.target / 60)} minutes`
      : `${value} of ${habit.target}${habit.unit ? ` ${habit.unit}` : ''}`;
  }
}

/**
 * Weekly overview (spec: habits-and-weekly): every habit across Monday to
 * Sunday, four summary cards, and a tap on a day toggles it exactly like the
 * check on Home (done becomes zero, anything else becomes the full target),
 * through the same write path, so the same Undo pill appears.
 */
export function WeeklyOverview() {
  const today = todayKey();
  const thisWeek = weekStart(today);
  const [start, setStart] = useState(thisWeek);
  const habits = useLiveQuery(() => listHabits(), []);
  const end = addDays(start, 6);
  const entries = useLiveQuery(() => loadRange(start, end), [start, end]);

  // Going back stops at the week of the oldest habit: older weeks can only be empty.
  const earliest = useMemo(() => {
    if (!habits || habits.length === 0) return thisWeek;
    return weekStart(toKey(new Date(Math.min(...habits.map((h) => h.createdAt)))));
  }, [habits, thisWeek]);

  const days = weekDays(start);
  const rows = useMemo(
    () => (habits && entries ? weekHabits(habits, entries, start) : []),
    [habits, entries, start],
  );
  const summary = useMemo(
    () => (habits && entries ? summarizeWeek(habits, entries, start, today) : null),
    [habits, entries, start, today],
  );
  const values = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of entries ?? []) map.set(`${entry.habitId}|${entry.date}`, entry.value);
    return map;
  }, [entries]);

  const tap = (habit: Habit, date: string) => {
    const prior = values.get(`${habit.id}|${date}`);
    void writeHabitValue(habit, date, toggleValue(habit, prior ?? 0), prior);
  };

  const loading = habits === undefined || entries === undefined;
  const pct = summary ? Math.round(summary.rate.rate * 100) : 0;

  return (
    <section aria-label="Weekly overview">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button type="button" aria-label="Previous week" disabled={start <= earliest}
                  onClick={() => setStart(addDays(start, -7))}
                  className="grid h-11 w-11 place-items-center rounded-full hover:bg-[var(--color-muted)] disabled:opacity-40">
            <ChevronLeft size={18} aria-hidden />
          </button>
          <p aria-live="polite" className="min-w-44 text-center text-sm font-bold">{weekRangeLabel(start)}</p>
          <button type="button" aria-label="Next week" disabled={start >= thisWeek}
                  onClick={() => setStart(addDays(start, 7))}
                  className="grid h-11 w-11 place-items-center rounded-full hover:bg-[var(--color-muted)] disabled:opacity-40">
            <ChevronRight size={18} aria-hidden />
          </button>
        </div>
        {start !== thisWeek && (
          <button type="button" onClick={() => setStart(thisWeek)}
                  className="min-h-11 rounded-full px-3 py-2 text-sm font-semibold text-[var(--color-accent-ink)] hover:bg-[var(--color-muted)]">
            This week
          </button>
        )}
      </div>

      <div role="region" aria-label="Week summary" className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="glass-card p-3">
          <p className="text-xs font-bold uppercase tracking-widest text-[var(--color-subtle)]">Week rate</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums">{summary ? `${pct}%` : '—'}</p>
          <p className="text-xs text-[var(--color-subtle)]">{summary ? `${summary.rate.completed} of ${summary.rate.scheduled}` : ' '}</p>
        </div>
        <div className="glass-card p-3">
          <p className="text-xs font-bold uppercase tracking-widest text-[var(--color-subtle)]">Completions</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums">{summary ? summary.completions : '—'}</p>
          <p className="text-xs text-[var(--color-subtle)]">this week</p>
        </div>
        <div className="glass-card p-3">
          <p className="text-xs font-bold uppercase tracking-widest text-[var(--color-subtle)]">Best day</p>
          <p className="mt-1 text-2xl font-extrabold">{summary?.bestDay ? formatWeekday(summary.bestDay.date) : '—'}</p>
          <p className="text-xs text-[var(--color-subtle)]">
            {summary?.bestDay ? `${summary.bestDay.count} ${summary.bestDay.count === 1 ? 'habit' : 'habits'} done` : ' '}
          </p>
        </div>
        <div className="glass-card p-3">
          <p className="text-xs font-bold uppercase tracking-widest text-[var(--color-subtle)]">Top habit</p>
          <p className="mt-1 line-clamp-2 break-words text-lg font-extrabold leading-tight">{summary?.topHabit ? summary.topHabit.habit.name : '—'}</p>
          <p className="text-xs text-[var(--color-subtle)]">
            {summary?.topHabit ? `${summary.topHabit.days}/${summary.topHabit.scheduled} days` : ' '}
          </p>
        </div>
      </div>

      {loading ? (
        <p className="skeleton p-6 text-center text-sm text-[var(--color-subtle)]">Loading…</p>
      ) : habits.length === 0 ? (
        <Link href="/add-habit" className="glass-card block p-6 text-center text-sm text-[var(--color-subtle)]">
          No habits yet — create one.
        </Link>
      ) : rows.length === 0 ? (
        <p className="glass-card p-6 text-center text-sm text-[var(--color-subtle)]">Nothing was scheduled this week.</p>
      ) : (
        <div className="glass-card -mx-2 p-2 sm:mx-0 sm:p-3">
          <div data-testid="week-header" aria-hidden="true" className={`${ROW} pb-1`}>
            <span className="hidden md:block" />
            <div className={CELLS}>
              {days.map((day, i) => (
                <span key={day}
                      className={`flex flex-col items-center text-[11px] font-semibold leading-tight ${
                        day === today ? 'text-[var(--color-accent-ink)]' : 'text-[var(--color-subtle)]'
                      }`}>
                  {WEEKDAYS[i]}
                  <span className="text-xs tabular-nums">{fromKey(day).getDate()}</span>
                </span>
              ))}
            </div>
          </div>
          <ul aria-label="Habits this week">
            {rows.map((habit) => {
              const HabitIcon = nameIcon(habit.icon);
              return (
                <li key={habit.id} className={`${ROW} border-t border-[var(--color-line)] py-3`}>
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full" style={{ background: habit.color }}>
                      <HabitIcon size={16} color="#fff" aria-hidden />
                    </span>
                    <span data-testid="week-habit-name"
                          className="line-clamp-2 break-words text-sm font-bold text-[var(--color-fg)]">{habit.name}</span>
                  </div>
                  <div className={CELLS}>
                    {days.map((day) => {
                      const value = values.get(`${habit.id}|${day}`) ?? 0;
                      const state = cellState(habit, day, value, today);
                      const label = `${habit.name}, ${formatWeekday(day)} ${formatShort(day)}: ${stateText(habit, state, value)}`;
                      const current = day === today ? 'date' : undefined;
                      if (state === 'off' || state === 'future') {
                        return (
                          <span key={day} role="img" aria-label={label} aria-current={current}
                                className={`${CELL} border-2 border-dashed border-[var(--color-line)] ${state === 'future' ? 'opacity-50' : ''}`} />
                        );
                      }
                      return (
                        <button key={day} type="button" aria-label={label} aria-pressed={state === 'done'}
                                aria-current={current} onClick={() => tap(habit, day)}
                                className={`${CELL} border-2 ${
                                  state === 'done'
                                    ? 'border-[var(--color-shadow-ink)] bg-[var(--color-accent)] text-[var(--color-on-accent)]'
                                    : state === 'partial'
                                      ? 'border-[var(--color-accent)] bg-[var(--glass-bg)] text-[var(--color-accent-ink)]'
                                      : 'border-[var(--color-edge-soft)] bg-[var(--glass-bg)]'
                                }`}>
                          {state === 'done' && <Check size={20} strokeWidth={3} aria-hidden />}
                          {state === 'partial' && <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-[var(--color-accent)]" />}
                        </button>
                      );
                    })}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
