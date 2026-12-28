'use client';
import {
  Archive, ArchiveRestore, ChevronDown, ChevronUp, Flame, GripVertical, Pencil, Trash2, Trophy,
} from 'lucide-react';
import { useState } from 'react';
import { categoryIcon, nameIcon } from '@/lib/icons';
import { frequencyLabel } from '@/lib/labels';
import type { HabitSummary } from '@/lib/habitStats';
import type { HabitView } from '@/lib/habitFilter';
import type { Habit } from '@/lib/types';

const NO_SUMMARY: HabitSummary = { current: 0, best: 0, total: 0 };
const ACTION = 'btn-glass min-h-11 px-4 py-2 text-sm';

interface HabitListProps {
  habits: Habit[];
  summaries: Record<string, HabitSummary>;
  view: HabitView;
  /** Reorder mode: grip and move buttons replace the other actions. */
  reorder: boolean;
  onEdit: (id: string) => void;
  onArchive: (id: string) => void;
  onRestore: (id: string) => void;
  onDelete: (id: string) => void;
  onReorder: (habits: Habit[]) => void;
}

/**
 * The manage list (spec: habits-and-weekly). Each row reads at a glance: icon,
 * name, intention and schedule, then streak, best and total. Actions are
 * labelled 44px buttons under the text so a long name never gets squeezed.
 */
export function HabitList({
  habits, summaries, view, reorder, onEdit, onArchive, onRestore, onDelete, onReorder,
}: HabitListProps) {
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [announce, setAnnounce] = useState('');
  // A confirmation for a habit that has since left the list is stale: ignore it.
  const confirmId = pendingDelete && habits.some((habit) => habit.id === pendingDelete) ? pendingDelete : null;
  const categories = [...new Set(habits.map((habit) => habit.category))].sort();

  const drop = (target: Habit) => {
    if (!dragId || dragId === target.id) return;
    const source = habits.find((habit) => habit.id === dragId);
    if (!source || source.category !== target.category) return;   // reorder within a category only
    const siblings = habits.filter((habit) => habit.category === target.category)
      .sort((a, b) => a.order - b.order);
    const from = siblings.findIndex((habit) => habit.id === dragId);
    const to = siblings.findIndex((habit) => habit.id === target.id);
    const next = [...siblings];
    next.splice(to, 0, next.splice(from, 1)[0]);
    onReorder([
      ...habits.filter((habit) => habit.category !== target.category),
      ...next.map((habit, index) => ({ ...habit, order: index })),
    ]);
    setDragId(null);
  };

  // Spec R5: keyboard move, same within-category rule as drag, persisted through
  // the same onReorder (atomic bulk put).
  const move = (habit: Habit, dir: -1 | 1) => {
    const siblings = habits.filter((other) => other.category === habit.category)
      .sort((a, b) => a.order - b.order);
    const from = siblings.findIndex((other) => other.id === habit.id);
    const to = from + dir;
    if (from < 0 || to < 0 || to >= siblings.length) return;
    const next = [...siblings];
    next.splice(to, 0, next.splice(from, 1)[0]);
    onReorder([
      ...habits.filter((other) => other.category !== habit.category),
      ...next.map((other, index) => ({ ...other, order: index })),
    ]);
    setAnnounce(`${habit.name} moved ${dir === -1 ? 'up' : 'down'}`);
  };

  return (
    <div className="flex flex-col gap-5">
      <p role="status" aria-live="polite" className="sr-only">{announce}</p>
      {categories.map((category) => {
        const Icon = categoryIcon(category);
        const list = habits.filter((habit) => habit.category === category).sort((a, b) => a.order - b.order);
        return (
          <section key={category}>
            <h3 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[var(--color-subtle)]">
              <Icon size={14} aria-hidden /> {category}
            </h3>
            <ul className="flex flex-col gap-3">
              {list.map((habit, index) => {
                const HabitIcon = nameIcon(habit.icon);
                const summary = summaries[habit.id] ?? NO_SUMMARY;
                return (
                  <li key={habit.id} data-testid={`habit-row-${habit.id}`}
                      draggable={reorder}
                      onDragStart={reorder ? () => setDragId(habit.id) : undefined}
                      onDragOver={reorder ? (e) => e.preventDefault() : undefined}
                      onDrop={reorder ? () => drop(habit) : undefined}
                      className="glass-row px-3 py-3">
                    <div className="flex items-start gap-3">
                      {reorder && (
                        <GripVertical size={18} className="mt-3 shrink-0 cursor-grab text-[var(--color-subtle)]" aria-hidden />
                      )}
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full" style={{ background: habit.color }}>
                        <HabitIcon size={20} color="#fff" aria-hidden />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 break-words text-sm font-bold text-[var(--color-fg)]">{habit.name}</p>
                        <p className="mt-0.5 text-xs text-[var(--color-subtle)]">
                          {habit.intention} · {frequencyLabel(habit.frequency)}
                        </p>
                        <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-[var(--color-fg)]">
                          {view === 'archived' ? (
                            <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[var(--color-subtle)]">Archived</span>
                          ) : (
                            <span className="flex items-center gap-1">
                              <Flame size={13} className="text-[var(--color-amber)]" fill="currentColor" aria-hidden />
                              <span className="sr-only">Current streak</span>{summary.current}
                            </span>
                          )}
                          <span className="flex items-center gap-1">
                            <Trophy size={13} className="text-[var(--color-accent-ink)]" aria-hidden />
                            <span className="sr-only">Best streak</span>{summary.best}
                          </span>
                          <span className="font-medium text-[var(--color-subtle)]">{summary.total} total</span>
                        </p>
                      </div>
                      {reorder && (
                        <div className="flex shrink-0 gap-1">
                          <button type="button" aria-label={`Move ${habit.name} up`} disabled={index === 0}
                                  onClick={() => move(habit, -1)}
                                  className="chip h-11 w-11 !min-w-0 disabled:opacity-40">
                            <ChevronUp size={16} aria-hidden />
                          </button>
                          <button type="button" aria-label={`Move ${habit.name} down`} disabled={index === list.length - 1}
                                  onClick={() => move(habit, 1)}
                                  className="chip h-11 w-11 !min-w-0 disabled:opacity-40">
                            <ChevronDown size={16} aria-hidden />
                          </button>
                        </div>
                      )}
                    </div>
                    {!reorder && (confirmId === habit.id ? (
                      <div className="mt-3 rounded-2xl border-2 border-[var(--color-edge)] bg-[var(--color-blush)] p-3 text-sm">
                        <p className="mb-2 font-semibold">
                          Delete “{habit.name}” and all of its history?
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button type="button" onClick={() => setPendingDelete(null)} className={ACTION}>Cancel</button>
                          <button type="button"
                                  onClick={() => { onDelete(habit.id); setPendingDelete(null); }}
                                  className="min-h-11 rounded-full border-2 border-[var(--color-shadow-ink)] bg-red-600 px-4 py-2 text-sm font-bold text-white">
                            Yes, delete
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button type="button" aria-label={`Edit ${habit.name}`} onClick={() => onEdit(habit.id)} className={ACTION}>
                          <Pencil size={15} aria-hidden /> Edit
                        </button>
                        {view === 'archived' ? (
                          <button type="button" aria-label={`Restore ${habit.name}`} onClick={() => onRestore(habit.id)} className={ACTION}>
                            <ArchiveRestore size={15} aria-hidden /> Restore
                          </button>
                        ) : (
                          <button type="button" aria-label={`Archive ${habit.name}`} onClick={() => onArchive(habit.id)} className={ACTION}>
                            <Archive size={15} aria-hidden /> Archive
                          </button>
                        )}
                        <button type="button" aria-label={`Delete ${habit.name}`} onClick={() => setPendingDelete(habit.id)}
                                className={`${ACTION} text-[var(--color-danger)]`}>
                          <Trash2 size={15} aria-hidden /> Delete
                        </button>
                      </div>
                    ))}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
