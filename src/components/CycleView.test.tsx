import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAll } from '@/lib/repo';
import { saveCycleDay } from '@/lib/cycleRepo';
import { addDays } from '@/lib/dates';
import type { Cursor } from './MonthNav';
import { CycleView } from './CycleView';

const TODAY = '2026-12-11';
vi.mock('@/lib/dates', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/dates')>();
  return { ...actual, todayKey: () => '2026-12-11' };
});
const WAIT = { timeout: 5000 } as const;

function Harness({ start = { y: 2026, m: 11 } }: { start?: Cursor }) {
  const [cursor, setCursor] = useState<Cursor>(start);
  return <CycleView cursor={cursor} setCursor={setCursor} />;
}
const logPeriod = async (start: string, n = 5) => {
  for (let i = 0; i < n; i++) await saveCycleDay({ date: addDays(start, i), flow: 'medium' }, TODAY);
};
const cell = (label: RegExp) => screen.findByLabelText(label, {}, WAIT);

beforeEach(async () => { await clearAll(); });

describe('CycleView: nothing logged yet', () => {
  it('explains how to start, with one primary action that opens today', async () => {
    render(<Harness />);
    expect(await screen.findByRole('heading', { name: 'Start your cycle log' }, WAIT)).toBeInTheDocument();
    expect(screen.getByText(/Your own patterns|Patterns appear after 3 full cycles with mood logs. So far: 0 of 3./)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Log period' }));
    expect(await screen.findByRole('dialog')).toHaveTextContent('Friday, December 11');
  });

  it('shows the legend and the birth-control note', async () => {
    render(<Harness />);
    const legend = await screen.findByTestId('cycle-legend', {}, WAIT);
    for (const text of ['Period', 'Predicted period', 'Fertile (estimate)', 'Ovulation (estimate)',
      'Lower fertility (estimate)', 'Mood or feelings logged']) {
      expect(within(legend).getByText(text)).toBeInTheDocument();
    }
    expect(legend).toHaveTextContent('Fertile and lower-fertility days are estimates from your past cycles. They are not birth control.');
  });

  it('lets past days and today open the sheet, but never a future day', async () => {
    render(<Harness />);
    const past = await cell(/^December 3: nothing logged$/);
    expect(past.tagName).toBe('BUTTON');
    const future = await cell(/^December 12: upcoming$/);
    expect(future.tagName).toBe('SPAN');
    expect(future).toHaveAttribute('aria-disabled', 'true');
    expect(await cell(/^December 11: /)).toHaveAttribute('aria-current', 'date');
  });
});

describe('CycleView: one period logged', () => {
  beforeEach(async () => { await logPeriod('2026-12-01'); });

  it('summarises today: cycle day, phase, next period and the general mood note', async () => {
    render(<Harness />);
    expect(await screen.findByRole('heading', { name: 'Day 11 of your cycle' }, WAIT)).toBeInTheDocument();
    expect(screen.getByText('Fertile window (estimate)')).toBeInTheDocument();
    expect(screen.getByText('Next period in about 18 days (Dec 29).')).toBeInTheDocument();
    expect(screen.getByText('Based on a typical 28-day cycle until you log your next period.')).toBeInTheDocument();
    expect(screen.getByText('Some people feel more social or confident around ovulation.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log today' })).toHaveClass('btn-primary');
  });

  it('shades each day with a state and a shape, not colour alone', async () => {
    render(<Harness />);
    const period = await cell(/^December 1: period, medium flow$/);
    expect(period).toHaveAttribute('data-mark', 'period');
    expect(period.querySelector('[data-icon="period"]')).not.toBeNull();
    const fertile = await cell(/^December 10: fertile window, estimate$/);
    expect(fertile.querySelector('[data-icon="fertile"]')).not.toBeNull();
    const ovulation = await cell(/^December 15: ovulation, estimate$/);
    expect(ovulation.querySelector('[data-icon="ovulation"]')).not.toBeNull();
    const lower = await cell(/^December 20: lower-fertility estimate$/);
    expect(lower).toHaveAttribute('data-mark', 'lower');
    const predicted = await cell(/^December 29: predicted period$/);
    expect(predicted.querySelector('[data-icon="predicted"]')).not.toBeNull();
    expect(predicted).toHaveAttribute('aria-disabled', 'true');
  });

  it('marks a day with a mood or feelings, and names them', async () => {
    await saveCycleDay({ date: '2026-12-08', mood: 2, tags: ['irritable', 'tired'] }, TODAY);
    render(<Harness />);
    const day = await cell(/^December 8: lower-fertility estimate; mood low; tired, irritable$/);
    expect(day.querySelector('[data-icon="logged"]')).not.toBeNull();
  });

  it('shows spotting with its own shape and never as a period', async () => {
    await saveCycleDay({ date: '2026-12-07', flow: 'spotting' }, TODAY);
    render(<Harness />);
    const day = await cell(/^December 7: spotting; lower-fertility estimate$/);
    expect(day.querySelector('[data-icon="spotting"]')).not.toBeNull();
    expect(day).toHaveAttribute('data-mark', 'lower');
  });

  it('follows the month cursor to a predicted period next month', async () => {
    render(<Harness />);
    await cell(/^December 1: /);
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    expect(await cell(/^January 26: predicted period$/)).toBeInTheDocument();
  });

  it('updates as soon as a day is saved', async () => {
    render(<Harness />);
    await cell(/^December 9: lower-fertility estimate$/);
    await saveCycleDay({ date: '2026-12-09', mood: 5 }, TODAY);
    expect(await cell(/^December 9: lower-fertility estimate; mood great$/)).toBeInTheDocument();
  });

  it('saves through the day sheet', async () => {
    render(<Harness />);
    fireEvent.click(await cell(/^December 7: /));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(within(dialog).getByRole('group', { name: 'Mood' })).getByRole('button', { name: 'Okay' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await cell(/^December 7: lower-fertility estimate; mood okay$/)).toBeInTheDocument();
  });
});

describe('CycleView: late and patterns', () => {
  it('says when a period is late, calmly, and predicts nothing ahead', async () => {
    await logPeriod('2026-11-01');
    render(<Harness />);
    expect(await screen.findByText('Your period is 12 days later than your usual 28-day cycle.', {}, WAIT)).toBeInTheDocument();
    expect(screen.getByText(/Cycles shift with stress/)).toBeInTheDocument();
    expect(screen.queryByText('Fertile window (estimate)')).not.toBeInTheDocument();
    expect(await cell(/^December 20: upcoming$/)).toHaveAttribute('data-mark', 'none');
  });

  it('shows her own pattern once three full cycles have mood logs', async () => {
    const starts = ['2026-08-01', '2026-08-29', '2026-09-26', '2026-10-24', '2026-11-21'];
    for (const s of starts) await logPeriod(s, 4);
    for (const s of starts.slice(1)) {
      await saveCycleDay({ date: addDays(s, -2), mood: 1, tags: ['irritable'] }, TODAY);
      await saveCycleDay({ date: addDays(s, -3), mood: 2, tags: ['irritable'] }, TODAY);
      await saveCycleDay({ date: addDays(s, -21), mood: 5 }, TODAY);
    }
    render(<Harness />);
    expect(await screen.findByText('Your mood tends to dip in the days before your period.', {}, WAIT)).toBeInTheDocument();
    const list = screen.getByRole('heading', { name: 'Your patterns' }).closest('section')!;
    expect(list).toHaveTextContent('Before your period');
    expect(list).toHaveTextContent('Mostly low (8 days logged). Often: Irritable');
    expect(list).toHaveTextContent('After your period');
  });
});
