import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Habit } from '@/lib/types';
import { HabitRow } from './HabitRow';

const boolHabit: Habit = {
  id: 'b1', name: 'Take a Cold Shower', icon: 'showerHead', color: '#3b82f6',
  category: 'Morning', intention: 'Do Hard Things', type: 'boolean', target: 1, unit: '',
  frequency: [0, 1, 2, 3, 4, 5, 6], order: 0, createdAt: 0,
};
const qtyHabit: Habit = { ...boolHabit, id: 'q1', name: 'Drink Water', type: 'quantity', target: 8, unit: 'cups' };
const timerHabit: Habit = { ...boolHabit, id: 't1', name: 'Meditate', type: 'timer', target: 900 };
const spanish: Habit = { ...qtyHabit, name: 'Learn Spanish', target: 45, unit: 'minutes' };
const base = { streak: 0, onToggle: vi.fn(), onStep: vi.fn(), onOpenTimer: vi.fn(), onOpenValue: vi.fn() };
const row = () => document.querySelector('li') as HTMLElement;

/**
 * UI refresh: one primary action per row. Yes/no = a check. Quantity = a single
 * +1 (corrections go through Undo or the exact-value sheet). Timer = Play, with a
 * quiet check so a timer habit can still be marked done by hand.
 */
describe('HabitRow: yes/no', () => {
  it('shows the name and frequency, with exactly one control: the check', () => {
    render(<HabitRow habit={boolHabit} value={0} {...base} />);
    expect(screen.getByText('Take a Cold Shower')).toBeInTheDocument();
    expect(screen.getByText('Every day')).toBeInTheDocument();
    expect(within(row()).getAllByRole('button')).toHaveLength(1);
  });

  it('toggles from the check, and the name flips with the state', () => {
    const onToggle = vi.fn();
    const { rerender } = render(<HabitRow habit={boolHabit} value={0} {...base} onToggle={onToggle} />);
    fireEvent.click(screen.getByRole('button', { name: 'Mark Take a Cold Shower done' }));
    expect(onToggle).toHaveBeenCalledTimes(1);
    rerender(<HabitRow habit={boolHabit} value={1} {...base} onToggle={onToggle} />);
    expect(screen.getByRole('button', { name: 'Mark Take a Cold Shower not done' })).toBeInTheDocument();
  });

  it('prints the done state with the accent tokens and the not-done state quietly', () => {
    const { rerender } = render(<HabitRow habit={boolHabit} value={0} {...base} />);
    const open = screen.getByRole('button', { name: 'Mark Take a Cold Shower done' });
    expect(open.className).toContain('text-[var(--color-subtle)]');
    expect(open.className).not.toContain('bg-[var(--color-accent)]');
    rerender(<HabitRow habit={boolHabit} value={1} {...base} />);
    const done = screen.getByRole('button', { name: 'Mark Take a Cold Shower not done' });
    expect(done.className).toContain('bg-[var(--color-accent)]');
    expect(done.className).toContain('text-[var(--color-on-accent)]');
    expect(done.querySelector('svg.lucide-check')).toBeInTheDocument();
  });
});

describe('HabitRow: quantity', () => {
  it('shows the count and a single +1 that steps by exactly one', () => {
    const onStep = vi.fn();
    render(<HabitRow habit={qtyHabit} value={4} {...base} onStep={onStep} />);
    expect(screen.getByText('Every day, 4/8 cups')).toBeInTheDocument();
    const plus = screen.getByRole('button', { name: 'Add one cups' });
    expect(plus).toHaveTextContent('+1');
    fireEvent.click(plus);
    expect(onStep).toHaveBeenCalledTimes(1);
    expect(onStep).toHaveBeenCalledWith(1);
  });

  it('has no minus button, no percent ring text and no separate check while in progress', () => {
    render(<HabitRow habit={qtyHabit} value={4} {...base} />);
    expect(screen.queryByRole('button', { name: /remove one/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^mark drink water/i })).not.toBeInTheDocument();
    expect(row().textContent).not.toMatch(/\b50\b/);          // the old "50" percent badge is gone
    expect(within(row()).getAllByRole('button')).toHaveLength(2);   // body (exact value) + +1
  });

  it('at zero the +1 is available, and a one-unit target completes with one tap', () => {
    const onStep = vi.fn();
    render(<HabitRow habit={{ ...qtyHabit, target: 1, unit: 'time' }} value={0} {...base} onStep={onStep} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add one time' }));
    expect(onStep).toHaveBeenCalledWith(1);
  });

  it('falls back to "unit" when the habit has no unit', () => {
    render(<HabitRow habit={{ ...qtyHabit, unit: '' }} value={1} {...base} />);
    expect(screen.getByRole('button', { name: 'Add one unit' })).toBeInTheDocument();
  });

  it('at the target the +1 is replaced by the done check, which unticks', () => {
    const onToggle = vi.fn();
    render(<HabitRow habit={qtyHabit} value={8} {...base} onToggle={onToggle} />);
    expect(screen.queryByRole('button', { name: /add one/i })).not.toBeInTheDocument();   // can never go past the cap
    const done = screen.getByRole('button', { name: 'Mark Drink Water not done' });
    expect(done.className).toContain('bg-[var(--color-accent)]');
    expect(done.className).toContain('text-[var(--color-on-accent)]');
    fireEvent.click(done);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('opens the exact-value sheet from the count area, with the normative done and not-done names', () => {
    const onOpenValue = vi.fn();
    const { rerender } = render(<HabitRow habit={spanish} value={44} {...base} onOpenValue={onOpenValue} />);
    fireEvent.click(screen.getByRole('button', { name: 'Set exact value for Learn Spanish' }));
    expect(onOpenValue).toHaveBeenCalledTimes(1);
    rerender(<HabitRow habit={spanish} value={45} {...base} onOpenValue={onOpenValue} />);
    expect(screen.getByRole('button', {
      name: 'Set exact value for Learn Spanish, 45 of 45 minutes, completed',
    })).toBeInTheDocument();
  });

  it('never displays a value above the target (R1)', () => {
    render(<HabitRow habit={spanish} value={50} {...base} />);
    expect(screen.getByText('Every day, 45/45 minutes')).toBeInTheDocument();
    expect(screen.getByRole('button', {
      name: 'Set exact value for Learn Spanish, 45 of 45 minutes, completed',
    })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /add one/i })).not.toBeInTheDocument();
  });

  it('never displays a negative or non-finite value', () => {
    const { rerender } = render(<HabitRow habit={qtyHabit} value={-3} {...base} />);
    expect(screen.getByText('Every day, 0/8 cups')).toBeInTheDocument();
    rerender(<HabitRow habit={qtyHabit} value={Number.NaN} {...base} />);
    expect(screen.getByText('Every day, 0/8 cups')).toBeInTheDocument();
  });
});

describe('HabitRow: timer', () => {
  it('shows Play as the primary control and a quiet check for marking done by hand', () => {
    const onOpenTimer = vi.fn();
    const onToggle = vi.fn();
    render(<HabitRow habit={timerHabit} value={300} {...base} onOpenTimer={onOpenTimer} onToggle={onToggle} />);
    expect(screen.getByText('Every day, 5 minutes/15 minutes')).toBeInTheDocument();
    const play = screen.getByRole('button', { name: 'Open timer for Meditate' });
    expect(play.querySelector('svg.lucide-play')).toBeInTheDocument();
    expect(play.className).toContain('btn-primary');                    // the pink primary pill
    fireEvent.click(play);
    expect(onOpenTimer).toHaveBeenCalledTimes(1);
    const check = screen.getByRole('button', { name: 'Mark Meditate done' });
    expect(check.className).not.toContain('bg-[var(--color-accent)]');
    fireEvent.click(check);
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(within(row()).getAllByRole('button')).toHaveLength(2);
  });

  it('when done, the accent moves to the check and Play stays available with a completed name', () => {
    render(<HabitRow habit={timerHabit} value={900} {...base} />);
    const play = screen.getByRole('button', { name: 'Open timer for Meditate, 15 of 15 minutes, completed' });
    expect(play.className).not.toContain('btn-primary');
    const done = screen.getByRole('button', { name: 'Mark Meditate not done' });
    expect(done.className).toContain('bg-[var(--color-accent)]');
  });
});

describe('HabitRow: layout, progress and streak', () => {
  it('keeps row spacing tight at xl so long names fit beside the chrome', () => {
    render(<HabitRow habit={qtyHabit} value={4} {...base} />);
    const flow = document.querySelector<HTMLElement>('li > div[class*="items-center"]');
    expect(flow).not.toBeNull();
    const classes = flow!.className.split(/\s+/);
    expect(classes).toContain('gap-3');
    expect(classes).toContain('xl:gap-2');
  });

  it('lets a long name wrap to two lines instead of cutting it off at a few letters', () => {
    render(<HabitRow habit={{ ...qtyHabit, name: 'Record every expense today' }} value={0} {...base} />);
    const name = screen.getByText('Record every expense today');
    expect(name.className).toContain('line-clamp-2');
    expect(name.className).not.toContain('truncate');
    expect(name.className).toContain('text-[var(--color-fg)]');
  });

  it('lets the frequency line wrap too, so a timer row never cuts its minutes off', () => {
    render(<HabitRow habit={timerHabit} value={300} {...base} />);
    const meta = screen.getByText('Every day, 5 minutes/15 minutes');
    expect(meta.className).toContain('line-clamp-2');
    expect(meta.className).not.toContain('truncate');
  });

  it('draws progress as a ring around the icon, not as a coloured wash', () => {
    render(<HabitRow habit={qtyHabit} value={6} {...base} />);
    expect(screen.queryByTestId('habit-fill')).not.toBeInTheDocument();
    const arc = row().querySelector('[data-progress]')!;
    const radius = (48 - 4 * 2) / 2;
    const circumference = 2 * Math.PI * radius;
    expect(Number(arc.getAttribute('stroke-dashoffset'))).toBeCloseTo(circumference * 0.25, 3);   // 6/8 done
    expect(arc.closest('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('the ring is empty at zero and full when a yes/no habit is done', () => {
    const { rerender } = render(<HabitRow habit={boolHabit} value={0} {...base} />);
    const radius = (48 - 4 * 2) / 2;
    const circumference = 2 * Math.PI * radius;
    expect(Number(row().querySelector('[data-progress]')!.getAttribute('stroke-dashoffset'))).toBeCloseTo(circumference, 3);
    rerender(<HabitRow habit={boolHabit} value={1} {...base} />);
    expect(Number(row().querySelector('[data-progress]')!.getAttribute('stroke-dashoffset'))).toBeCloseTo(0, 3);
  });

  it('keeps the habit colour in the icon and ring only, on a plain themed surface', () => {
    render(<HabitRow habit={qtyHabit} value={6} {...base} />);
    expect(row().className).toContain('glass-row');
    expect(row().style.background).toBe('');
    expect(row().querySelector('[data-progress]')!.getAttribute('stroke')).toBe('#3b82f6');
    const icon = row().querySelector('span[style]') as HTMLElement;
    expect(icon.style.background).toBe('rgb(59, 130, 246)');
  });

  it('shows the streak inline with the frequency, only when there is one, and never over a control', () => {
    const { rerender } = render(<HabitRow habit={boolHabit} value={0} {...base} streak={0} />);
    expect(screen.queryByTestId('flame-badge')).not.toBeInTheDocument();
    rerender(<HabitRow habit={boolHabit} value={0} {...base} streak={7} />);
    const badge = screen.getByTestId('flame-badge');
    expect(badge).toHaveTextContent('7');
    expect(badge.className).not.toContain('absolute');
    expect(badge.parentElement).toContainElement(screen.getByText('Every day'));
    expect(within(row()).getAllByRole('button')).toHaveLength(1);       // still just the check
  });

  it('every control is at least a 44px target', () => {
    for (const [habit, value] of [[boolHabit, 0], [qtyHabit, 2], [qtyHabit, 8], [timerHabit, 100], [timerHabit, 900]] as const) {
      const { unmount } = render(<HabitRow habit={habit} value={value} {...base} />);
      for (const button of within(row()).getAllByRole('button')) {
        // the exact-value body is a wide tap area; every icon button is h-11 w-11, the +1 is a btn-primary pill
        expect(/h-11 w-11|btn-primary|min-h-11/.test(button.className)).toBe(true);
      }
      unmount();
    }
  });

  it('keeps the row text on theme tokens, never fixed white', () => {
    render(<HabitRow habit={boolHabit} value={0} {...base} />);
    expect(screen.getByText('Every day').className).toContain('text-[var(--color-subtle)]');
    expect(row().innerHTML).not.toMatch(/text-white/);
  });
});
