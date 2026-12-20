import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dismissCompletionToast } from '@/lib/completionToast';
import { addDays, todayKey } from '@/lib/dates';
import { db } from '@/lib/db';
import { clearAll, newId, putEntry, putHabit } from '@/lib/repo';
import type { Habit } from '@/lib/types';
import { CompletionToast } from './CompletionToast';
import { blankHabit, HabitsPanel } from './HabitsPanel';

// data-next-link marks router-rendered anchors so tests can tell a real
// next/link apart from a hand-written <a> (both render <a> in jsdom).
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} data-next-link="" {...rest}>{children}</a>
  ),
}));
const habit = (over: Partial<Habit> = {}): Habit => ({
  id: newId(), name: 'Meditate', icon: 'flower2', color: '#c026d3', category: 'Morning',
  intention: 'Study', type: 'boolean', target: 1, unit: '',
  frequency: [0, 1, 2, 3, 4, 5, 6], order: 0, createdAt: 0, ...over,
});
const mount = () => render(<><HabitsPanel /><CompletionToast /></>);
const rowOf = async (name: string) => {
  const label = await screen.findByText(name);
  return label.closest('li') as HTMLElement;
};
beforeEach(async () => { await clearAll(); });
afterEach(() => { dismissCompletionToast(); });

describe('HabitsPanel: loading and empty (spec R3)', () => {
  it('shows Loading… on first paint, never an empty list mid-load', () => {
    render(<HabitsPanel />);
    expect(screen.getByText('Loading…')).toBeInTheDocument();
    expect(screen.queryByTestId(/^habit-row-/)).not.toBeInTheDocument();
  });

  it('constructs a blank habit with the add-habit detail defaults', () => {
    expect(blankHabit()).toMatchObject({ difficulty: 'medium', reminderTime: '' });
  });

  it('shows the empty state once loaded with no habits', async () => {
    render(<HabitsPanel />);
    const cta = await screen.findByRole('link', { name: 'No habits yet — create one.' });
    expect(cta).toHaveAttribute('href', '/add-habit');
    expect(cta).toHaveAttribute('data-next-link');
  });

  it('shows plain Active / Archived labels (no 0 counts) until the habits have loaded', async () => {
    render(<HabitsPanel />);
    expect(screen.getByRole('button', { name: 'Active' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Archived' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Active 0' })).toBeInTheDocument();
  });

  it('shimmers the loading line and offers New habit as the primary pill', async () => {
    render(<HabitsPanel />);
    expect(screen.getByText('Loading…').className).toContain('skeleton');
    const add = await screen.findByRole('link', { name: /new habit/i });
    expect(add.className).toContain('btn-primary');
    expect(add).toHaveAttribute('href', '/add-habit');
  });
});

describe('HabitsPanel: search, category and the Active / Archived view', () => {
  beforeEach(async () => {
    await putHabit(habit({ name: 'Drink water', category: 'Health' }));
    await putHabit(habit({ name: 'Morning run', category: 'Fitness', intention: 'Be strong' }));
    await putHabit(habit({ name: 'Old meditation', category: 'Mindfulness', pauses: [{ from: '2026-01-01' }] }));
  });

  it('shows the counts on the two view buttons', async () => {
    mount();
    expect(await screen.findByRole('button', { name: 'Active 2' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Archived 1' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('lists only active habits by default and only archived ones on the Archived view', async () => {
    mount();
    expect(await screen.findByText('Drink water')).toBeInTheDocument();
    expect(screen.queryByText('Old meditation')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Archived 1' }));
    expect(await screen.findByText('Old meditation')).toBeInTheDocument();
    expect(screen.queryByText('Drink water')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Restore Old meditation' })).toBeInTheDocument();
  });

  it('searches as you type, case-insensitively', async () => {
    mount();
    await screen.findByText('Drink water');
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search habits' }), { target: { value: 'RUN' } });
    expect(screen.getByText('Morning run')).toBeInTheDocument();
    expect(screen.queryByText('Drink water')).not.toBeInTheDocument();
  });

  it('filters by category', async () => {
    mount();
    await screen.findByText('Drink water');
    fireEvent.change(screen.getByRole('combobox', { name: 'Filter by category' }), { target: { value: 'Health' } });
    expect(screen.getByText('Drink water')).toBeInTheDocument();
    expect(screen.queryByText('Morning run')).not.toBeInTheDocument();
  });

  it('says so when nothing matches, and Clear filters brings everything back', async () => {
    mount();
    await screen.findByText('Drink water');
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search habits' }), { target: { value: 'zzz' } });
    expect(screen.getByText('No habits match your filters.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByText('Drink water')).toBeInTheDocument();
    expect((screen.getByRole('searchbox', { name: 'Search habits' }) as HTMLInputElement).value).toBe('');
  });

  it('keeps the search and category when switching between Active and Archived', async () => {
    mount();
    await screen.findByText('Drink water');
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search habits' }), { target: { value: 'med' } });
    expect(screen.getByText('No habits match your filters.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Archived 1' }));
    expect(await screen.findByText('Old meditation')).toBeInTheDocument();
  });

  it('explains an empty Archived view', async () => {
    await clearAll();
    await putHabit(habit({ name: 'Only active' }));
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Archived 0' }));
    expect(await screen.findByText(/nothing archived/i)).toBeInTheDocument();
  });

  it('offers every category that exists, once, sorted', async () => {
    mount();
    await screen.findByText('Drink water');
    const options = within(screen.getByRole('combobox', { name: 'Filter by category' })).getAllByRole('option')
      .map((option) => option.textContent);
    expect(options).toEqual(['All categories', 'Fitness', 'Health', 'Mindfulness']);
  });
});

describe('HabitsPanel: archive, restore and Undo', () => {
  it('archiving moves the habit to Archived, pauses it from today, and keeps its history', async () => {
    const h = habit({ name: 'Read' });
    await putHabit(h);
    await putEntry(h.id, addDays(todayKey(), -3), 1);
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Archive Read' }));
    await waitFor(async () => expect((await db.habits.get(h.id))?.pauses).toEqual([{ from: todayKey() }]));
    expect(screen.queryByText('Read')).not.toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Archived 1' })).toBeInTheDocument();
    expect((await db.entries.get(`${h.id}_${addDays(todayKey(), -3)}`))?.value).toBe(1);
  });

  it('offers Undo, and Undo of an archive puts the habit back exactly as it was', async () => {
    const h = habit({ name: 'Read' });
    await putHabit(h);
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Archive Read' }));
    expect(await screen.findByTestId('undo-toast')).toHaveTextContent('Read archived');
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect('pauses' in ((await db.habits.get(h.id)) ?? {})).toBe(false));
    expect(await screen.findByText('Read')).toBeInTheDocument();
  });

  it('restoring closes the pause today, and Undo reopens the same pause', async () => {
    const start = addDays(todayKey(), -10);
    const h = habit({ name: 'Read', pauses: [{ from: start }] });
    await putHabit(h);
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Archived 1' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Restore Read' }));
    await waitFor(async () => expect((await db.habits.get(h.id))?.pauses).toEqual([{ from: start, to: todayKey() }]));
    expect(await screen.findByTestId('undo-toast')).toHaveTextContent('Read restored');
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect((await db.habits.get(h.id))?.pauses).toEqual([{ from: start }]));
  });

  it('Undo does nothing if the habit was changed in between', async () => {
    const h = habit({ name: 'Read' });
    await putHabit(h);
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Archive Read' }));
    await screen.findByTestId('undo-toast');
    await waitFor(async () => expect((await db.habits.get(h.id))?.pauses).toBeDefined());
    await putHabit({ ...(await db.habits.get(h.id))!, pauses: [{ from: '2020-01-01', to: '2020-02-01' }] });
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect((await db.habits.get(h.id))?.pauses).toEqual([{ from: '2020-01-01', to: '2020-02-01' }]);
  });
});

describe('HabitsPanel: stats on every row', () => {
  it('shows current streak, best streak and total from the real history', async () => {
    const h = habit({ name: 'Read' });
    await putHabit(h);
    const today = todayKey();
    for (const offset of [0, 1, 2]) await putEntry(h.id, addDays(today, -offset), 1);
    for (const offset of [10, 11, 12, 13, 14]) await putEntry(h.id, addDays(today, -offset), 1);
    mount();
    const row = await rowOf('Read');
    await waitFor(() => expect(row).toHaveTextContent('8 total'));
    expect(within(row).getByText('Current streak').parentElement).toHaveTextContent('3');
    expect(within(row).getByText('Best streak').parentElement).toHaveTextContent('5');
  });
});

describe('HabitsPanel: reorder', () => {
  beforeEach(async () => {
    await putHabit(habit({ id: 'a', name: 'First', order: 0 }));
    await putHabit(habit({ id: 'b', name: 'Second', order: 1 }));
  });

  it('turns on move controls and persists a move', async () => {
    mount();
    await screen.findByText('First');
    fireEvent.click(screen.getByRole('button', { name: 'Reorder' }));
    expect(screen.getByRole('button', { name: 'Reorder' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(await screen.findByRole('button', { name: 'Move Second up' }));
    await waitFor(async () => expect((await db.habits.get('b'))?.order).toBe(0));
    expect((await db.habits.get('a'))?.order).toBe(1);
  });

  it('is unavailable while a search or category filter is on, so hidden habits never collide', async () => {
    mount();
    await screen.findByText('First');
    expect(screen.getByRole('button', { name: 'Reorder' })).toBeEnabled();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search habits' }), { target: { value: 'first' } });
    expect(screen.getByRole('button', { name: 'Reorder' })).toBeDisabled();
  });

  it('leaves reorder mode when a filter is applied', async () => {
    mount();
    await screen.findByText('First');
    fireEvent.click(screen.getByRole('button', { name: 'Reorder' }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search habits' }), { target: { value: 'first' } });
    expect(screen.queryByRole('button', { name: /^move /i })).not.toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Edit First' })).toBeInTheDocument();
  });

  it('needs at least two habits to be offered', async () => {
    await clearAll();
    await putHabit(habit({ name: 'Solo' }));
    mount();
    await screen.findByText('Solo');
    expect(screen.getByRole('button', { name: 'Reorder' })).toBeDisabled();
  });

  it('is unavailable on the Archived view', async () => {
    mount();
    await screen.findByText('First');
    fireEvent.click(screen.getByRole('button', { name: /^Archived/ }));
    expect(screen.getByRole('button', { name: 'Reorder' })).toBeDisabled();
  });

  it('never touches an archived habit\'s order', async () => {
    await putHabit(habit({ id: 'z', name: 'Archived one', order: 7, pauses: [{ from: '2026-01-01' }] }));
    mount();
    await screen.findByText('First');
    fireEvent.click(screen.getByRole('button', { name: 'Reorder' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Move Second up' }));
    await waitFor(async () => expect((await db.habits.get('b'))?.order).toBe(0));
    expect((await db.habits.get('z'))?.order).toBe(7);
  });
});

describe('HabitsPanel: edit and delete', () => {
  it('editing an archived habit keeps its pause history', async () => {
    const h = habit({ name: 'Old name', pauses: [{ from: '2026-01-01', to: '2026-02-01' }, { from: '2026-03-01' }] });
    await putHabit(h);
    mount();
    fireEvent.click(await screen.findByRole('button', { name: /^Archived/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Edit Old name' }));
    fireEvent.change(await screen.findByLabelText(/habit name/i), { target: { value: 'New name' } });
    fireEvent.click(screen.getByRole('button', { name: /save habit/i }));
    await waitFor(async () => expect((await db.habits.get(h.id))?.name).toBe('New name'));
    expect((await db.habits.get(h.id))?.pauses).toEqual([{ from: '2026-01-01', to: '2026-02-01' }, { from: '2026-03-01' }]);
  });

  it('deleting asks first, then removes the habit and its history', async () => {
    const h = habit({ name: 'Read' });
    await putHabit(h);
    await putEntry(h.id, todayKey(), 1);
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Delete Read' }));
    fireEvent.click(screen.getByRole('button', { name: /yes, delete/i }));
    await waitFor(async () => expect(await db.habits.get(h.id)).toBeUndefined());
    expect(await db.entries.get(`${h.id}_${todayKey()}`)).toBeUndefined();
    expect(await screen.findByRole('link', { name: 'No habits yet — create one.' })).toBeInTheDocument();
  });
});
