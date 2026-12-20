import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Habit } from '@/lib/types';
import { HabitList } from './HabitList';

const h = (id: string, name: string, category: string, order: number, over: Partial<Habit> = {}): Habit => ({
  id, name, icon: 'flower2', color: '#c026d3', category, intention: 'Study',
  type: 'boolean', target: 1, unit: '', frequency: [0, 1, 2, 3, 4, 5, 6], order, createdAt: 0, ...over,
});
const summaries = { a: { current: 13, best: 58, total: 88 }, b: { current: 0, best: 4, total: 9 } };
const noop = { onEdit: vi.fn(), onArchive: vi.fn(), onRestore: vi.fn(), onDelete: vi.fn(), onReorder: vi.fn() };
const view = (props: Partial<React.ComponentProps<typeof HabitList>> = {}) => render(
  <HabitList habits={[h('a', 'Meditate', 'Morning', 0), h('b', 'Read', 'Evening', 0)]}
             summaries={summaries} view="active" reorder={false} {...noop} {...props} />,
);

describe('HabitList: reading a row', () => {
  it('groups habits by category', () => {
    view();
    expect(screen.getByText('Morning')).toBeInTheDocument();
    expect(screen.getByText('Evening')).toBeInTheDocument();
  });

  it('shows the intention and the schedule', () => {
    view();
    expect(within(screen.getByTestId('habit-row-a')).getByText('Study · Every day')).toBeInTheDocument();
  });

  it('shows current streak, best streak and total, each with a spoken label', () => {
    view();
    const row = screen.getByTestId('habit-row-a');
    expect(within(row).getByText('Current streak')).toHaveClass('sr-only');
    expect(within(row).getByText('Best streak')).toHaveClass('sr-only');
    expect(row).toHaveTextContent('13');
    expect(row).toHaveTextContent('58');
    expect(row).toHaveTextContent('88 total');
  });

  it('falls back to zeros for a habit with no summary yet', () => {
    view({ habits: [h('z', 'Brand new', 'Morning', 0)] });
    expect(screen.getByTestId('habit-row-z')).toHaveTextContent('0 total');
  });

  it('frosts every manage-screen habit row', () => {
    view();
    expect(document.querySelectorAll('li.glass-row').length).toBe(2);
  });

  it('wraps a long name instead of cutting it off', () => {
    view({ habits: [h('a', 'Record every single expense I make today', 'Morning', 0)] });
    const name = screen.getByText('Record every single expense I make today');
    expect(name.className).toContain('line-clamp-2');
    expect(name.className).not.toContain('truncate');
  });
});

describe('HabitList: actions on an active habit', () => {
  it('offers Edit, Archive and Delete as labelled 44px buttons', () => {
    view();
    for (const [label, text] of [['Edit Meditate', 'Edit'], ['Archive Meditate', 'Archive'], ['Delete Meditate', 'Delete']]) {
      const button = screen.getByRole('button', { name: label });
      expect(button).toHaveTextContent(text);
      expect(button.className).toContain('min-h-11');
    }
    expect(screen.queryByRole('button', { name: /restore/i })).not.toBeInTheDocument();
  });

  it('opens the editor from Edit', () => {
    const onEdit = vi.fn();
    view({ onEdit });
    fireEvent.click(screen.getByRole('button', { name: 'Edit Meditate' }));
    expect(onEdit).toHaveBeenCalledWith('a');
  });

  it('archives from Archive', () => {
    const onArchive = vi.fn();
    view({ onArchive });
    fireEvent.click(screen.getByRole('button', { name: 'Archive Meditate' }));
    expect(onArchive).toHaveBeenCalledWith('a');
  });

  it('asks inside the row before deleting, and Cancel puts the actions back', () => {
    const onDelete = vi.fn();
    view({ onDelete });
    fireEvent.click(screen.getByRole('button', { name: 'Delete Meditate' }));
    const row = screen.getByTestId('habit-row-a');
    expect(within(row).getByText(/delete “meditate” and all of its history\?/i)).toBeInTheDocument();
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.click(within(row).getByRole('button', { name: 'Cancel' }));
    expect(within(row).getByRole('button', { name: 'Delete Meditate' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Meditate' }));
    fireEvent.click(screen.getByRole('button', { name: /yes, delete/i }));
    expect(onDelete).toHaveBeenCalledWith('a');
  });

  it('only one delete confirmation is open at a time', () => {
    view();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Meditate' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete Read' }));
    expect(screen.getAllByRole('button', { name: /yes, delete/i })).toHaveLength(1);
    expect(within(screen.getByTestId('habit-row-b')).getByRole('button', { name: /yes, delete/i })).toBeInTheDocument();
  });

  it('drops a stale confirmation when its habit disappears from the list', () => {
    const { rerender } = view();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Meditate' }));
    rerender(<HabitList habits={[h('b', 'Read', 'Evening', 0)]} summaries={summaries} view="active" reorder={false} {...noop} />);
    expect(screen.queryByText(/delete “/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /yes, delete/i })).not.toBeInTheDocument();
  });
});

describe('HabitList: the Archived view', () => {
  const archived = [h('a', 'Meditate', 'Morning', 0, { pauses: [{ from: '2026-06-01' }] })];

  it('offers Restore and Delete (and Edit), but not Archive', () => {
    view({ view: 'archived', habits: archived });
    expect(screen.getByRole('button', { name: 'Restore Meditate' })).toHaveTextContent('Restore');
    expect(screen.getByRole('button', { name: 'Delete Meditate' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit Meditate' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^archive/i })).not.toBeInTheDocument();
  });

  it('restores from Restore', () => {
    const onRestore = vi.fn();
    view({ view: 'archived', habits: archived, onRestore });
    fireEvent.click(screen.getByRole('button', { name: 'Restore Meditate' }));
    expect(onRestore).toHaveBeenCalledWith('a');
  });

  it('says it is archived and shows no live streak, only best and total', () => {
    view({ view: 'archived', habits: archived });
    const row = screen.getByTestId('habit-row-a');
    expect(within(row).getByText('Archived')).toBeInTheDocument();
    expect(within(row).queryByText('Current streak')).not.toBeInTheDocument();
    expect(row).toHaveTextContent('58');
    expect(row).toHaveTextContent('88 total');
  });
});

describe('HabitList: reorder mode', () => {
  const two = [h('a', 'Meditate', 'Morning', 0), h('b', 'Read', 'Morning', 1)];

  it('outside reorder mode there are no move controls and rows do not drag', () => {
    view({ habits: two });
    expect(screen.queryByRole('button', { name: /move/i })).not.toBeInTheDocument();
    expect(screen.getByTestId('habit-row-a')).not.toHaveAttribute('draggable', 'true');
  });

  it('in reorder mode the row shows move controls and hides edit, archive and delete', () => {
    view({ habits: two, reorder: true });
    expect(screen.getByRole('button', { name: 'Move Meditate down' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^(edit|archive|delete)/i })).not.toBeInTheDocument();
    expect(screen.getByTestId('habit-row-a')).toHaveAttribute('draggable', 'true');
  });

  it('reorders within a category when dropped', async () => {
    const onReorder = vi.fn();
    view({ habits: two, reorder: true, onReorder });
    const first = screen.getByTestId('habit-row-a');
    const second = screen.getByTestId('habit-row-b');
    fireEvent.dragStart(first);
    fireEvent.dragOver(second);
    fireEvent.drop(second);
    await waitFor(() => expect(onReorder).toHaveBeenCalled());
    expect(onReorder.mock.calls[0][0].map((x: Habit) => x.id)).toEqual(['b', 'a']);
  });

  it('does not reorder across categories', () => {
    const onReorder = vi.fn();
    view({ reorder: true, onReorder });                       // a is Morning, b is Evening
    fireEvent.dragStart(screen.getByTestId('habit-row-a'));
    fireEvent.drop(screen.getByTestId('habit-row-b'));
    expect(onReorder).not.toHaveBeenCalled();
  });

  it('moves a habit within its category via keyboard buttons', () => {
    const onReorder = vi.fn();
    view({ habits: two, reorder: true, onReorder });
    expect(screen.getByRole('button', { name: 'Move Meditate up' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Move Read up' }));
    const [reordered] = onReorder.mock.calls[0];
    expect(reordered.map((x: Habit) => x.id)).toEqual(['b', 'a']);
    expect(reordered.map((x: Habit) => x.order)).toEqual([0, 1]);
  });

  it('disables moves past the edge and announces the move', () => {
    view({ habits: two, reorder: true });
    expect(screen.getByRole('button', { name: 'Move Read down' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Move Read up' }));
    expect(screen.getByRole('status')).toHaveTextContent('Read moved up');
  });
});
