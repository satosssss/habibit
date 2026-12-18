import { act, fireEvent, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { celebrateIfCompleted, dismissCompletionToast, showUndoToast } from '@/lib/completionToast';
import type { Habit } from '@/lib/types';
import { CompletionToast } from './CompletionToast';

vi.mock('@/lib/seed', () => ({ seedIfEmpty: vi.fn(() => Promise.resolve()) }));
vi.mock('next/navigation', () => ({ usePathname: () => '/today' }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

const qty: Habit = {
  id: 'q1', name: 'Drink Water', icon: 'target', color: '#6366f1', category: 'Health',
  intention: 'Feel Better', type: 'quantity', target: 8, unit: 'cups',
  frequency: [0, 1, 2, 3, 4, 5, 6], order: 0, createdAt: 0,
};

afterEach(() => { dismissCompletionToast(); vi.restoreAllMocks(); });

describe('CompletionToast (A2 R2)', () => {
  it('renders nothing until a habit completes', () => {
    render(<CompletionToast />);
    expect(screen.queryByTestId('completion-toast')).not.toBeInTheDocument();
  });

  it('announces the exact copy in a polite status region', () => {
    render(<CompletionToast />);
    act(() => { celebrateIfCompleted(qty, 0, 8); });
    const toast = screen.getByRole('status');
    expect(toast).toHaveAttribute('data-testid', 'completion-toast');
    expect(toast).toHaveAttribute('aria-live', 'polite');
    expect(toast).toHaveTextContent('Nice work — Drink Water is done!');
  });

  it('dismisses on tap', () => {
    render(<CompletionToast />);
    act(() => { celebrateIfCompleted(qty, 0, 8); });
    fireEvent.click(screen.getByRole('button', { name: /nice work/i }));
    expect(screen.queryByTestId('completion-toast')).not.toBeInTheDocument();
  });

  it('never blocks taps and sits above the sheet layer (A2)', () => {
    render(<CompletionToast />);
    act(() => { celebrateIfCompleted(qty, 0, 8); });
    const region = screen.getByTestId('completion-toast');
    expect(region.className).toContain('pointer-events-none');  // taps behind pass through
    expect(region.className).toContain('z-[60]');               // Sheet is z-50 (Sheet.tsx:92)
    expect(screen.getByTestId('toast-card').className).toContain('pointer-events-auto');
  });

  it('uses a motion-safe entrance animation (A2)', () => {
    render(<CompletionToast />);
    act(() => { celebrateIfCompleted(qty, 0, 8); });
    expect(screen.getByTestId('toast-card').className)
      .toContain('motion-safe:animate-[toast-in_200ms_ease-out]');
  });

  it('renders nothing during server prerender', () => {
    expect(renderToString(<CompletionToast />)).toBe('');
  });

  it('mounts in NavShell above the content', async () => {
    const { NavShell } = await import('./NavShell');
    render(<NavShell><main>content</main></NavShell>);
    expect(screen.queryByTestId('completion-toast')).not.toBeInTheDocument();
    act(() => { celebrateIfCompleted(qty, 0, 8); });
    expect(await screen.findByTestId('completion-toast')).toBeInTheDocument();
    expect(screen.getByText('content')).toBeInTheDocument();
  });

  it('is an inverse pill on theme tokens, never a fixed colour (UI refresh)', () => {
    render(<CompletionToast />);
    act(() => { celebrateIfCompleted(qty, 0, 8); });
    const card = screen.getByTestId('toast-card');
    expect(card.className).toContain('bg-[var(--color-inverse)]');
    expect(card.className).toContain('text-[var(--color-on-inverse)]');
    expect(card.className).not.toContain('bg-[var(--color-bg)]');
  });
  it('wraps a long message onto a second line instead of cutting it off beside the Undo pill', () => {
    render(<CompletionToast />);
    act(() => { showUndoToast('Nice work — Record Weight is done!', vi.fn(), { celebrate: true }); });
    const message = screen.getByText('Nice work — Record Weight is done!');
    expect(message.className).toContain('line-clamp-2');
    expect(message.className).not.toContain('truncate');
  });
  describe('Undo pill (UI refresh)', () => {
    it('a plain celebration has no Undo button', () => {
      render(<CompletionToast />);
      act(() => { celebrateIfCompleted(qty, 0, 8); });
      expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
    });
    it('shows an Undo pill, and tapping it runs the undo once and closes the toast', () => {
      const undo = vi.fn();
      render(<CompletionToast />);
      act(() => { showUndoToast('Drink Water: 3/8 cups', undo); });
      fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
      expect(undo).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId('undo-toast')).not.toBeInTheDocument();
    });
    it('uses the undo test id for a plain change and the completion test id for a completion', () => {
      render(<CompletionToast />);
      act(() => { showUndoToast('Drink Water: 3/8 cups', vi.fn()); });
      expect(screen.getByTestId('undo-toast')).toHaveTextContent('Drink Water: 3/8 cups');
      expect(screen.queryByTestId('completion-toast')).not.toBeInTheDocument();
      act(() => { showUndoToast('Nice work — Drink Water is done!', vi.fn(), { celebrate: true }); });
      expect(screen.getByTestId('completion-toast')).toHaveTextContent('Nice work — Drink Water is done!');
      expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument();
    });
    it('tapping the message still dismisses without undoing', () => {
      const undo = vi.fn();
      render(<CompletionToast />);
      act(() => { showUndoToast('Drink Water: 3/8 cups', undo); });
      fireEvent.click(screen.getByRole('button', { name: 'Drink Water: 3/8 cups' }));
      expect(undo).not.toHaveBeenCalled();
      expect(screen.queryByTestId('undo-toast')).not.toBeInTheDocument();
    });
    it('Undo is a 44px pill and the toast clears the floating action button', () => {
      render(<CompletionToast />);
      act(() => { showUndoToast('x', vi.fn()); });
      expect(screen.getByRole('button', { name: 'Undo' }).className).toContain('btn-primary');
      expect(screen.getByTestId('undo-toast').className).toContain('bottom-40');   // FAB sits at bottom-24 and is 56px tall
    });
    it('holds the countdown while hovered or focused and resumes afterwards', () => {
      vi.useFakeTimers();
      render(<CompletionToast />);
      act(() => { showUndoToast('x', vi.fn()); });
      const card = screen.getByTestId('toast-card');
      fireEvent.mouseEnter(card);
      act(() => { vi.advanceTimersByTime(30_000); });
      expect(screen.getByTestId('undo-toast')).toBeInTheDocument();
      fireEvent.mouseLeave(card);
      act(() => { vi.advanceTimersByTime(6100); });
      expect(screen.queryByTestId('undo-toast')).not.toBeInTheDocument();
      act(() => { showUndoToast('y', vi.fn()); });
      fireEvent.focus(screen.getByRole('button', { name: 'Undo' }));
      act(() => { vi.advanceTimersByTime(30_000); });
      expect(screen.getByTestId('undo-toast')).toBeInTheDocument();
    });
    it('is announced politely, once, as a status', () => {
      render(<CompletionToast />);
      act(() => { showUndoToast('Drink Water: 3/8 cups', vi.fn()); });
      expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite');
    });
  });
});
