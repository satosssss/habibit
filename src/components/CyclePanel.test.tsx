import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clearAll } from '@/lib/repo';
import { countCycleDays, saveCycleDay } from '@/lib/cycleRepo';
import { CYCLE_KEY, isCycleEnabled, setCycleEnabled } from '@/lib/cycleSetting';
import { todayKey } from '@/lib/dates';
import { CyclePanel } from './CyclePanel';

beforeEach(async () => { await clearAll(); localStorage.clear(); setCycleEnabled(false); });
afterEach(() => { setCycleEnabled(false); });

const toggle = () => screen.getByRole('button', { name: 'Show cycle tracking in Calendar' });

describe('CyclePanel', () => {
  it('is off by default and explains that the log is private', () => {
    render(<CyclePanel />);
    expect(screen.getByRole('heading', { level: 2, name: 'Cycle tracking' })).toBeInTheDocument();
    expect(toggle()).toHaveAttribute('aria-pressed', 'false');
    expect(toggle()).toHaveClass('chip');
    expect(screen.getByText(/stays on this device/i)).toBeInTheDocument();
    expect(screen.getByText(/not synced, exported or sent to AI/i)).toBeInTheDocument();
  });

  it('turns tracking on and off on this device', () => {
    render(<CyclePanel />);
    fireEvent.click(toggle());
    expect(toggle()).toHaveAttribute('aria-pressed', 'true');
    expect(localStorage.getItem(CYCLE_KEY)).toBe('on');
    expect(screen.getByText(/Calendar, under Cycle/)).toBeInTheDocument();
    fireEvent.click(toggle());
    expect(isCycleEnabled()).toBe(false);
  });

  it('offers no delete button when there is nothing to delete', async () => {
    render(<CyclePanel />);
    await waitFor(() => expect(toggle()).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Delete cycle log' })).not.toBeInTheDocument();
  });

  it('keeps the log when switched off, and says so', async () => {
    await saveCycleDay({ date: todayKey(), flow: 'light' }, todayKey());
    setCycleEnabled(true);
    render(<CyclePanel />);
    fireEvent.click(toggle());
    expect(await screen.findByText(/Your cycle log is still on this device/)).toBeInTheDocument();
    expect(await countCycleDays()).toBe(1);
  });

  it('deletes the whole log only after confirmation', async () => {
    await saveCycleDay({ date: todayKey(), flow: 'light' }, todayKey());
    render(<CyclePanel />);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete cycle log' }));
    expect(screen.getByText("Delete your whole cycle log? This can't be undone.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await countCycleDays()).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Delete cycle log' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }));
    await waitFor(async () => expect(await countCycleDays()).toBe(0));
    expect(await screen.findByRole('status')).toHaveTextContent('Cycle log deleted.');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Delete cycle log' })).not.toBeInTheDocument());
  });
});
