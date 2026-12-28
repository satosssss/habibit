'use client';
import { Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useMemo, useState } from 'react';
import { archivedHabit, restoredHabit } from '@/lib/archive';
import { showUndoToast } from '@/lib/completionToast';
import { todayKey } from '@/lib/dates';
import { canReorder, countByView, filterHabits, type HabitView } from '@/lib/habitFilter';
import { habitSummary, type HabitSummary } from '@/lib/habitStats';
import {
  deleteHabit, listHabits, newId, putHabit, putHabits, restorePauses, setHabitArchived,
} from '@/lib/repo';
import { allTimeStart } from '@/lib/stats';
import { useEntriesRange } from '@/lib/useEntriesRange';
import { useLiveQuery } from '@/lib/useLiveQuery';
import { reportWriteError } from '@/lib/writeError';
import type { Habit } from '@/lib/types';
import { HabitForm } from './HabitForm';
import { HabitList } from './HabitList';

// Shared draft for a brand-new habit: the /add-habit scratch flow seeds the
// form with this.
export const blankHabit = (): Habit => ({
  id: newId(), name: '', icon: 'target', color: '#6366f1', category: 'Morning',
  intention: '', type: 'boolean', target: 1, unit: '',
  frequency: [0, 1, 2, 3, 4, 5, 6], order: 0, createdAt: Date.now(),
  difficulty: 'medium', reminderTime: '',
});

/**
 * The manage screen: search, category filter, Active / Archived, per-habit
 * stats, archive with Undo, and an opt-in reorder mode. See the spec
 * docs/superpowers/specs/2026-12-10-habits-and-weekly-design.md.
 */
export function HabitsPanel() {
  const habits = useLiveQuery(() => listHabits(), []);
  const today = todayKey();
  const entries = useEntriesRange(allTimeStart(habits ?? []), today);
  const [editing, setEditing] = useState<Habit | null>(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [view, setView] = useState<HabitView>('active');
  const [reorderOn, setReorderOn] = useState(false);

  const categories = useMemo(
    () => [...new Set((habits ?? []).map((h) => h.category))].sort(),
    [habits],
  );
  const intentions = useMemo(
    () => [...new Set((habits ?? []).map((h) => h.intention).filter(Boolean))].sort(),
    [habits],
  );
  // A category that no longer exists (its last habit was deleted) must not leave
  // the list empty behind a select that shows nothing selected.
  const activeCategory = categories.includes(category) ? category : '';
  const filter = { query, category: activeCategory, view };
  const counts = useMemo(() => countByView(habits ?? []), [habits]);
  const shown = useMemo(() => filterHabits(habits ?? [], filter), [habits, query, activeCategory, view]); // eslint-disable-line react-hooks/exhaustive-deps
  const summaries = useMemo(() => {
    const map: Record<string, HabitSummary> = {};
    if (!habits || !entries) return map;
    for (const habit of habits) map[habit.id] = habitSummary(habit, entries, today);
    return map;
  }, [habits, entries, today]);

  const reorderAllowed = canReorder(filter) && counts.active >= 2;
  const reordering = reorderOn && reorderAllowed;
  const filtering = query.trim() !== '' || activeCategory !== '';

  const save = useCallback(async (habit: Habit) => {
    try {
      await putHabit(habit);
      setEditing(null);
    } catch (err) { reportWriteError(err); }         // form stays open on failure
  }, []);

  // Archive and Restore take the habit back exactly as it was on Undo, and only
  // while it still holds the pauses that change wrote (spec P4).
  const change = useCallback(async (id: string, archive: boolean) => {
    const before = (habits ?? []).find((h) => h.id === id);
    if (!before) return;
    const expected = (archive ? archivedHabit(before, today) : restoredHabit(before, today)).pauses;
    try {
      if (!(await setHabitArchived(id, archive, today))) return;
    } catch (err) { reportWriteError(err); return; }
    showUndoToast(`${before.name} ${archive ? 'archived' : 'restored'}`, () => {
      void restorePauses(id, expected, before.pauses).catch(reportWriteError);
    });
  }, [habits, today]);

  const clearFilters = () => { setQuery(''); setCategory(''); };

  return (
    <section aria-label="Habit list" className="mb-6">
      <div className="glass-card mb-4 flex flex-col gap-3 p-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search size={16} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--color-subtle)]" />
            <input type="search" aria-label="Search habits" placeholder="Search habits…"
                   value={query} onChange={(e) => setQuery(e.target.value)}
                   className="glass-input !pl-10 text-base" />
          </div>
          <select aria-label="Filter by category" value={activeCategory}
                  onChange={(e) => setCategory(e.target.value)}
                  className="glass-input text-base sm:w-56">
            <option value="">All categories</option>
            {categories.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Show" className="flex gap-2">
            <button type="button" aria-pressed={view === 'active'} onClick={() => setView('active')}
                    className="chip px-4 text-sm">{habits ? `Active ${counts.active}` : 'Active'}</button>
            <button type="button" aria-pressed={view === 'archived'} onClick={() => setView('archived')}
                    className="chip px-4 text-sm">{habits ? `Archived ${counts.archived}` : 'Archived'}</button>
          </div>
          <button type="button" aria-pressed={reordering} disabled={!reorderAllowed}
                  title={filtering ? 'Clear the search and filters to reorder' : undefined}
                  onClick={() => setReorderOn((on) => !on)}
                  className="chip px-4 text-sm disabled:opacity-40">Reorder</button>
          <Link href="/add-habit" className="btn-primary ml-auto gap-1.5 px-5 py-2.5 text-sm">
            <Plus size={16} strokeWidth={3} aria-hidden /> New habit
          </Link>
        </div>
      </div>

      {habits === undefined ? (
        <p className="skeleton p-6 text-center text-sm text-[var(--color-subtle)]">Loading…</p>
      ) : habits.length === 0 ? (
        <Link href="/add-habit" className="glass-card block p-6 text-center text-sm text-[var(--color-subtle)]">
          No habits yet — create one.
        </Link>
      ) : shown.length === 0 ? (
        <div className="glass-card p-6 text-center text-sm text-[var(--color-subtle)]">
          {filtering ? (
            <>
              <p className="mb-3">No habits match your filters.</p>
              <button type="button" onClick={clearFilters} className="btn-glass px-5 py-2.5 text-sm">Clear filters</button>
            </>
          ) : view === 'archived' ? (
            <p>Nothing archived. Archiving pauses a habit without losing its history.</p>
          ) : (
            <p>No active habits. Restore one from Archived, or create a new habit.</p>
          )}
        </div>
      ) : (
        <HabitList
          habits={shown}
          summaries={summaries}
          view={view}
          reorder={reordering}
          onEdit={(id) => setEditing((habits ?? []).find((h) => h.id === id) ?? null)}
          onArchive={(id) => void change(id, true)}
          onRestore={(id) => void change(id, false)}
          onDelete={(id) => void deleteHabit(id).catch(reportWriteError)}
          onReorder={(next) => { void putHabits(next).catch(reportWriteError); }}
        />
      )}
      {editing && (
        <HabitForm
          habit={editing} open categories={categories} intentions={intentions}
          onSave={(h) => void save(h)} onClose={() => setEditing(null)}
        />
      )}
    </section>
  );
}

