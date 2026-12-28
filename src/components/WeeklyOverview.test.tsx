import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dismissCompletionToast } from '@/lib/completionToast';
import { db } from '@/lib/db';
import { clearAll, newId, putEntry, putHabit } from '@/lib/repo';
import type { Habit } from '@/lib/types';
import { CompletionToast } from './CompletionToast';
import { WeeklyOverview } from './WeeklyOverview';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

// A fixed "today": Wednesday 29 April 2026, so the week is Mon 27 Apr to Sun 3 May.
const habit = (over: Partial<Habit> = {}): Habit => ({
  id: newId(), name: 'Water', icon: 'droplet', color: '#3b82f6', category: 'Health', intention: 'Health',
  type: 'boolean', target: 1, unit: '', frequency: [0, 1, 2, 3, 4, 5, 6], order: 0, createdAt: 0, ...over,
});
const mount = () => render(<><WeeklyOverview /><CompletionToast /></>);
const value = async (h: Habit, date: string) => (await db.entries.get(`${h.id}_${date}`))?.value;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 3, 29, 10, 0));
  await clearAll();
});
afterEach(() => { dismissCompletionToast(); vi.useRealTimers(); });

describe('WeeklyOverview: the week and its navigation', () => {
  it('has nowhere to go back to when there are no habits yet', async () => {
    mount();
    await screen.findByText('Apr 27 – May 3, 2026');
    expect(screen.getByRole('button', { name: 'Previous week' })).toBeDisabled();
  });

  it('opens on the current week, Monday to Sunday, and cannot go past it', async () => {
    mount();
    expect(await screen.findByText('Apr 27 – May 3, 2026')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next week' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'This week' })).not.toBeInTheDocument();
  });

  it('goes back a week and forward again, and "This week" jumps home', async () => {
    await putHabit(habit());
    mount();
    await screen.findByText('Apr 27 – May 3, 2026');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Previous week' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }));
    expect(screen.getByText('Apr 20 – Apr 26, 2026')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next week' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }));
    expect(screen.getByText('Apr 13 – Apr 19, 2026')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'This week' }));
    expect(screen.getByText('Apr 27 – May 3, 2026')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next week' }));
    expect(screen.getByText('Apr 27 – May 3, 2026')).toBeInTheDocument();
  });

  it('stops going back at the week of the oldest habit', async () => {
    await putHabit(habit({ createdAt: new Date(2026, 3, 20, 9).getTime() }));    // Mon 20 Apr
    mount();
    await screen.findByText('Apr 27 – May 3, 2026');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Previous week' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }));
    expect(screen.getByText('Apr 20 – Apr 26, 2026')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous week' })).toBeDisabled();
  });

  it('announces the new range politely', async () => {
    mount();
    expect((await screen.findByText('Apr 27 – May 3, 2026')).closest('[aria-live]')).toHaveAttribute('aria-live', 'polite');
  });
});

describe('WeeklyOverview: summary cards', () => {
  it('shows week rate, completions, best day and top habit from the real data', async () => {
    const water = habit({ name: 'Water' });
    const run = habit({ name: 'Run', frequency: [1, 3, 5] });                  // Mon Wed Fri
    await putHabit(water);
    await putHabit(run);
    for (const d of ['2026-04-27', '2026-04-28', '2026-04-29']) await putEntry(water.id, d, 1);
    for (const d of ['2026-04-27', '2026-04-29']) await putEntry(run.id, d, 1);
    mount();
    // Mon..Wed so far: water 3 scheduled, run Mon+Wed = 2 → 5 scheduled, 5 done
    const summary = await screen.findByRole('region', { name: 'Week summary' });
    await waitFor(() => expect(within(summary).getByText('100%')).toBeInTheDocument());
    expect(within(summary).getByText('5 of 5')).toBeInTheDocument();
    expect(within(summary).getByText('Completions')).toBeInTheDocument();
    expect(within(summary).getByText('Mon')).toBeInTheDocument();                // best day (ties go to the earliest)
    expect(within(summary).getByText('2 habits done')).toBeInTheDocument();
    expect(within(summary).getByText('Water')).toBeInTheDocument();             // top habit
    expect(within(summary).getByText('3/3 days')).toBeInTheDocument();
  });

  it('shows dashes for best day and top habit when nothing is done yet', async () => {
    await putHabit(habit());
    mount();
    const summary = await screen.findByRole('region', { name: 'Week summary' });
    await waitFor(() => expect(within(summary).getByText('0%')).toBeInTheDocument());
    expect(within(summary).getAllByText('—')).toHaveLength(2);
  });

  it('does not let days that have not happened lower the rate', async () => {
    const h = habit();
    await putHabit(h);
    await putEntry(h.id, '2026-04-27', 1);
    await putEntry(h.id, '2026-04-28', 1);
    await putEntry(h.id, '2026-04-29', 1);
    mount();
    expect(await screen.findByText('100%')).toBeInTheDocument();                // not 3/7
  });
});

describe('WeeklyOverview: the summary cards never cut a name off', () => {
  it('lets a long top-habit name wrap to two lines', async () => {
    const h = habit({ name: 'Learn Spanish every single day' });
    await putHabit(h);
    await putEntry(h.id, '2026-04-27', 1);
    mount();
    const name = await screen.findByText('Learn Spanish every single day', { selector: 'p' });
    expect(name.className).toContain('line-clamp-2');
    expect(name.className).not.toContain('line-clamp-1');
  });
});

describe('WeeklyOverview: the grid', () => {
  it('lists one row per habit with seven day cells each, headed Mon to Sun', async () => {
    await putHabit(habit({ name: 'Water' }));
    mount();
    const row = (await screen.findByText('Water')).closest('li')!;
    expect(within(row).getAllByRole('button').length + within(row).queryAllByRole('img').length).toBe(7);
    const header = screen.getByTestId('week-header');
    expect(header).toHaveAttribute('aria-hidden', 'true');
    for (const day of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']) expect(within(header).getByText(day)).toBeInTheDocument();
  });

  it('gives every cell a spoken name with the habit, the day and its state', async () => {
    const h = habit({ name: 'Water' });
    await putHabit(h);
    await putEntry(h.id, '2026-04-27', 1);
    mount();
    expect(await screen.findByRole('button', { name: 'Water, Mon Apr 27: done' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Water, Tue Apr 28: not done' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('img', { name: 'Water, Thu Apr 30: upcoming' })).toBeInTheDocument();
  });

  it('marks today for assistive tech and locks the future', async () => {
    await putHabit(habit({ name: 'Water' }));
    mount();
    expect(await screen.findByRole('button', { name: 'Water, Wed Apr 29: not done' })).toHaveAttribute('aria-current', 'date');
    expect(screen.queryByRole('button', { name: /Thu Apr 30/ })).not.toBeInTheDocument();
  });

  it('shows days a habit is not scheduled as quiet, non-interactive cells', async () => {
    await putHabit(habit({ name: 'Run', frequency: [1, 3, 5] }));              // Mon Wed Fri
    mount();
    expect(await screen.findByRole('img', { name: 'Run, Tue Apr 28: not scheduled' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run, Wed Apr 29: not done' })).toBeInTheDocument();
  });

  it('shows quantity progress as partial and says how far', async () => {
    const q = habit({ name: 'Cups', type: 'quantity', target: 8, unit: 'cups' });
    await putHabit(q);
    await putEntry(q.id, '2026-04-27', 3);
    mount();
    expect(await screen.findByRole('button', { name: 'Cups, Mon Apr 27: 3 of 8 cups' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('every tappable cell is at least 44px tall', async () => {
    await putHabit(habit({ name: 'Water' }));
    mount();
    for (const button of (await screen.findByText('Water')).closest('li')!.querySelectorAll('button')) {
      expect(button.className).toContain('h-11');
    }
  });

  it('wraps a long habit name instead of cutting it off', async () => {
    await putHabit(habit({ name: 'Record every single expense I make today' }));
    mount();
    const name = await screen.findByText('Record every single expense I make today');
    expect(name.className).toContain('line-clamp-2');
  });

  it('groups like Home: category, then order', async () => {
    await putHabit(habit({ name: 'Zeta', category: 'Morning', order: 0 }));
    await putHabit(habit({ name: 'Alpha', category: 'Evening', order: 0 }));
    await putHabit(habit({ name: 'Beta', category: 'Morning', order: 1 }));
    mount();
    await screen.findByText('Zeta');
    const names = screen.getAllByTestId('week-habit-name').map((el) => el.textContent);
    expect(names).toEqual(['Alpha', 'Zeta', 'Beta']);
  });
});

describe('WeeklyOverview: tapping a day', () => {
  it('marks a day done, celebrates, and Undo removes the entry', async () => {
    const h = habit({ name: 'Water' });
    await putHabit(h);
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Water, Mon Apr 27: not done' }));
    await waitFor(async () => expect(await value(h, '2026-04-27')).toBe(1));
    expect(await screen.findByTestId('completion-toast')).toHaveTextContent('Nice work — Water is done!');
    expect(screen.getByRole('button', { name: 'Water, Mon Apr 27: done' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect(await value(h, '2026-04-27')).toBeUndefined());
  });

  it('unmarks a done day with an Undo that puts it back', async () => {
    const h = habit({ name: 'Water' });
    await putHabit(h);
    await putEntry(h.id, '2026-04-28', 1);
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Water, Tue Apr 28: done' }));
    await waitFor(async () => expect(await value(h, '2026-04-28')).toBe(0));
    expect(await screen.findByTestId('undo-toast')).toHaveTextContent('Water marked not done');
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect(await value(h, '2026-04-28')).toBe(1));
  });

  it('a tap on a partly done quantity day fills it to the target, like the check on Home', async () => {
    const q = habit({ name: 'Cups', type: 'quantity', target: 8, unit: 'cups' });
    await putHabit(q);
    await putEntry(q.id, '2026-04-27', 3);
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Cups, Mon Apr 27: 3 of 8 cups' }));
    await waitFor(async () => expect(await value(q, '2026-04-27')).toBe(8));
  });

  it('writes to the right day on a past week', async () => {
    const h = habit({ name: 'Water' });
    await putHabit(h);
    mount();
    await screen.findByText('Apr 27 – May 3, 2026');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Previous week' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Water, Sat Apr 25: not done' }));
    await waitFor(async () => expect(await value(h, '2026-04-25')).toBe(1));
    expect(await value(h, '2026-04-27')).toBeUndefined();
  });

  it('a failed write shows no toast and leaves the cell as it was', async () => {
    const h = habit({ name: 'Water' });
    await putHabit(h);
    const repo = await import('@/lib/repo');
    vi.spyOn(repo, 'putEntry').mockImplementationOnce(() => Promise.reject(new Error('quota')));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mount();
    fireEvent.click(await screen.findByRole('button', { name: 'Water, Mon Apr 27: not done' }));
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(screen.queryByTestId('undo-toast')).not.toBeInTheDocument();
    expect(screen.queryByTestId('completion-toast')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Water, Mon Apr 27: not done' })).toBeInTheDocument();
    vi.restoreAllMocks();
  });
});

describe('WeeklyOverview: archived habits (spec P3)', () => {
  it('shows a habit archived mid-week only for the days it was still active', async () => {
    await putHabit(habit({ name: 'Water', pauses: [{ from: '2026-04-29' }] }));          // archived today
    mount();
    expect(await screen.findByRole('button', { name: 'Water, Tue Apr 28: not done' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Water, Wed Apr 29: not scheduled' })).toBeInTheDocument();
  });

  it('does not list a habit archived before the week, but does in the earlier week', async () => {
    await putHabit(habit({ name: 'Old', pauses: [{ from: '2026-04-20' }] }));
    await putHabit(habit({ name: 'Live' }));
    mount();
    await screen.findByText('Live');
    expect(screen.queryByText('Old')).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Previous week' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }));           // Apr 20 – 26: archived all week
    expect(screen.queryByText('Old')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }));           // Apr 13 – 19: still active then
    expect(await screen.findByText('Old')).toBeInTheDocument();
  });
});

describe('WeeklyOverview: empty states', () => {
  it('says so when there are no habits at all', async () => {
    mount();
    expect(await screen.findByText(/no habits yet/i)).toBeInTheDocument();
  });

  it('says so when nothing was scheduled that week', async () => {
    await putHabit(habit({ name: 'New', createdAt: new Date(2026, 5, 1).getTime() }));
    mount();
    expect(await screen.findByText(/nothing was scheduled this week/i)).toBeInTheDocument();
  });
});
