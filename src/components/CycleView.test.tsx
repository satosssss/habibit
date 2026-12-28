import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { act, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAll } from '@/lib/repo';
import { dismissCompletionToast, runToastUndo, useToast } from '@/lib/completionToast';
import { countCycleDays, saveCycleDay } from '@/lib/cycleRepo';
import { hasSeenCycleHelp, markCycleHelpSeen, resetCycleHelpMemory } from '@/lib/cycleHelp';
import { addDays } from '@/lib/dates';
import type { Cursor } from './MonthNav';
import { CycleView } from './CycleView';

const TODAY = '2026-12-11';
vi.mock('@/lib/dates', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/dates')>();
  return { ...actual, todayKey: () => '2026-12-11' };
});
const WAIT = { timeout: 5000 } as const;

let toast: ReturnType<typeof useToast> = null;
function ToastProbe() { toast = useToast(); return null; }

function Harness({ start = { y: 2026, m: 11 } }: { start?: Cursor }) {
  const [cursor, setCursor] = useState<Cursor>(start);
  return <><ToastProbe /><CycleView cursor={cursor} setCursor={setCursor} /></>;
}
const logPeriod = async (start: string, n = 5) => {
  for (let i = 0; i < n; i++) await saveCycleDay({ date: addDays(start, i), flow: 'medium' }, TODAY);
};
const cell = (label: RegExp) => screen.findByLabelText(label, {}, WAIT);

beforeEach(async () => {
  await clearAll(); dismissCompletionToast(); toast = null;
  localStorage.clear(); resetCycleHelpMemory(); markCycleHelpSeen();     // the tutorial has its own tests below
});

describe('CycleView: nothing logged yet', () => {
  it('explains how to start, with one primary action that opens today', async () => {
    render(<Harness />);
    expect(await screen.findByRole('heading', { name: 'Start your cycle log' }, WAIT)).toBeInTheDocument();
    expect(screen.getByText(/Your own patterns|Patterns appear after 3 full cycles with mood logs. So far: 0 of 3./)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Log period' }));
    expect(await screen.findByRole('dialog', { name: 'Log a period' })).toBeInTheDocument();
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

describe('CycleView: forecast marks and self-correcting predictions', () => {
  // starts Sep 5, Oct 3 (28 days), Nov 5 (33 days); 4-day periods. Today is Dec 11.
  const seed = async () => { for (const s of ['2026-09-05', '2026-10-03', '2026-11-05']) await logPeriod(s, 4); };
  const dec = { y: 2026, m: 11 };

  it('keeps a dashed circle where the period was expected and shows the real one in solid pink', async () => {
    await seed();
    render(<Harness start={{ y: 2026, m: 10 }} />);
    const passed = await cell(/^November 1: lower-fertility estimate; period was expected here$/);
    expect(passed).toHaveAttribute('data-expected', 'passed');
    expect(passed).toHaveClass('rounded-full', 'border-dashed');
    expect(passed.querySelector('[data-icon="expected"]')).not.toBeNull();
    expect(passed.tagName).toBe('BUTTON');
    const actual = await cell(/^November 5: period, medium flow$/);
    expect(actual).not.toHaveAttribute('data-expected');
    expect(actual).toHaveAttribute('data-mark', 'period');
    expect(actual).toHaveClass('rounded-full');
    expect(actual.className).not.toContain('border-dashed');
  });

  it('keeps the circle on the expected days while the period is late', async () => {
    await seed();
    render(<Harness start={dec} />);
    const pending = await cell(/^December 6: period expected, not started yet$/);
    expect(pending).toHaveAttribute('data-expected', 'pending');
    expect(pending).toHaveClass('border-dashed');
    expect(await cell(/^December 9: period expected, not started yet$/)).toBeInTheDocument();
    expect(await cell(/^December 10: nothing logged$/)).not.toHaveAttribute('data-expected');
  });

  it('states how the last period compared and what predictions now use', async () => {
    await seed();
    render(<Harness start={dec} />);
    expect(await screen.findByText('Your last period came 5 days later than predicted.', {}, WAIT)).toBeInTheDocument();
    expect(screen.getByText('Based on your last 2 cycles (about 31 days).')).toBeInTheDocument();
    expect(screen.getByText('Your period is 5 days later than your usual 31-day cycle.')).toBeInTheDocument();
  });

  it('says nothing about timing when the last period followed a long logging gap', async () => {
    for (const start of ['2026-07-01', '2026-07-29', '2026-11-01']) await logPeriod(start, 4);
    render(<Harness start={dec} />);
    await screen.findByText(/later than your usual 28-day cycle/, {}, WAIT);
    expect(screen.queryByText(/Your last period came/)).not.toBeInTheDocument();
  });

  it('one tap logs "Period started today", keeps the mood, and Undo takes it back', async () => {
    await seed();
    await saveCycleDay({ date: TODAY, mood: 3, tags: ['tired'] }, TODAY);
    render(<Harness start={dec} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Period started today' }, WAIT));
    expect(await cell(/^December 11: period, medium flow; mood okay; tired$/)).toHaveAttribute('data-mark', 'period');
    expect(toast?.message).toBe('Period logged for today.');
    await act(async () => { runToastUndo(); await new Promise((r) => setTimeout(r, 50)); });
    expect(await cell(/^December 11: mood okay; tired$/)).toHaveAttribute('data-mark', 'none');
  });

  it('offers "Period continues today" with yesterday\'s flow when she is mid-period', async () => {
    await saveCycleDay({ date: '2026-12-09', flow: 'light' }, TODAY);
    await saveCycleDay({ date: '2026-12-10', flow: 'heavy' }, TODAY);
    render(<Harness />);
    expect(screen.queryByRole('button', { name: 'Period started today' })).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Period continues today' }, WAIT));
    expect(await cell(/^December 11: period, heavy flow$/)).toHaveAttribute('data-mark', 'period');
    expect(screen.queryByRole('button', { name: 'Period continues today' })).not.toBeInTheDocument();
  });

  it('offers "Period started today" when the period is due today', async () => {
    await logPeriod('2026-11-13');
    render(<Harness />);
    expect(await screen.findByRole('button', { name: 'Period started today' }, WAIT)).toHaveClass('btn-primary');
  });

  it('keeps Add details as the quiet way to the full sheet', async () => {
    await logPeriod('2026-11-13');
    render(<Harness />);
    const details = await screen.findByRole('button', { name: 'Add details' }, WAIT);
    expect(details).not.toHaveClass('btn-primary');
    fireEvent.click(details);
    expect(await screen.findByRole('dialog')).toHaveTextContent('Friday, December 11');
  });

  it('offers no quick period button mid-cycle', async () => {
    await logPeriod('2026-12-01');
    render(<Harness />);
    await screen.findByRole('button', { name: 'Log today' }, WAIT);
    expect(screen.queryByRole('button', { name: /Period (started|continues) today/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add details' })).not.toBeInTheDocument();
  });

  it('pauses predictions after 60 quiet days and asks for the latest period', async () => {
    await logPeriod('2026-09-01');
    render(<Harness />);
    expect(await screen.findByRole('heading', { name: 'Catch up your cycle log' }, WAIT)).toBeInTheDocument();
    expect(screen.getByText(/Your last logged period was 101 days ago, so predictions are paused/)).toBeInTheDocument();
    expect(screen.queryByText(/later than your usual/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Period started today/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log period' })).toBeInTheDocument();
  });

  it('explains the dashed circles in the legend', async () => {
    render(<Harness />);
    const legend = await screen.findByTestId('cycle-legend', {}, WAIT);
    expect(within(legend).getByText('Expected, came on another day')).toBeInTheDocument();
  });
});

describe('CycleView: Start of period and logging the last periods', () => {
  it('offers Start of period in the normal state, and it opens the Log a period form', async () => {
    await logPeriod('2026-12-01');
    render(<Harness />);
    const start = await screen.findByRole('button', { name: 'Start of period' }, WAIT);
    expect(start).not.toHaveClass('btn-primary');
    fireEvent.click(start);
    expect(await screen.findByRole('dialog', { name: 'Log a period' })).toBeInTheDocument();
  });

  it('also offers Start of period when the period is late, next to the one-tap button', async () => {
    await logPeriod('2026-11-01');
    render(<Harness />);
    expect(await screen.findByRole('button', { name: 'Period started today' }, WAIT)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start of period' })).toBeInTheDocument();
  });

  it('opens the form from the paused card too', async () => {
    await logPeriod('2026-09-01');
    render(<Harness />);
    fireEvent.click(await screen.findByRole('button', { name: 'Log period' }, WAIT));
    expect(await screen.findByRole('dialog', { name: 'Log a period' })).toBeInTheDocument();
  });

  it('adding her last 3 periods sets the cycle length and the next prediction', async () => {
    render(<Harness />);
    for (const startDate of ['2026-10-04', '2026-11-01', '2026-11-29']) {
      fireEvent.click(await screen.findByRole('button', { name: /^(Log period|Start of period)$/ }, WAIT));
      const dialog = await screen.findByRole('dialog', { name: 'Log a period' });
      fireEvent.change(within(dialog).getByLabelText('Another date'), { target: { value: startDate } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Save period' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    }
    expect(await countCycleDays()).toBe(15);
    expect(await screen.findByText('Based on your last 2 cycles (about 28 days).', {}, WAIT)).toBeInTheDocument();
    expect(screen.getByText('Next period in about 16 days (Dec 27).')).toBeInTheDocument();
  });
});

describe('CycleView: first-time tutorial and Help', () => {
  beforeEach(() => { localStorage.clear(); resetCycleHelpMemory(); });
  const tutorial = () => screen.findByRole('dialog', { name: 'How the cycle tracker works' }, WAIT);

  it('opens by itself the first time, then never again after it is closed', async () => {
    const first = render(<Harness />);
    await tutorial();
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(hasSeenCycleHelp()).toBe(true);
    first.unmount();
    render(<Harness />);
    await screen.findByRole('heading', { name: 'Start your cycle log' }, WAIT);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('counts closing it any way as seen', async () => {
    const first = render(<Harness />);
    await tutorial();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(hasSeenCycleHelp()).toBe(true);
    first.unmount();
    localStorage.clear(); resetCycleHelpMemory();
    render(<Harness />);
    await tutorial();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(hasSeenCycleHelp()).toBe(true);
  });

  it('shows no tutorial and no Help button until the data has loaded', () => {
    render(<Harness />);
    expect(screen.queryByRole('button', { name: /Help/ })).not.toBeInTheDocument();
  });

  it('the Help button reopens it any time from step 1', async () => {
    markCycleHelpSeen();
    render(<Harness />);
    const help = await screen.findByRole('button', { name: /Help/ }, WAIT);
    expect(help).toHaveTextContent('Help');
    fireEvent.click(help);
    await tutorial();
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    fireEvent.click(screen.getByRole('button', { name: /Help/ }));
    await tutorial();
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument();
  });

  it('Add my periods closes the tutorial and opens the Log a period form', async () => {
    render(<Harness />);
    await tutorial();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add my periods' }));
    expect(await screen.findByRole('dialog', { name: 'Log a period' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'How the cycle tracker works' })).not.toBeInTheDocument();
    expect(hasSeenCycleHelp()).toBe(true);
  });

  it('keeps the tutorial out of the way of data that is already there', async () => {
    await logPeriod('2026-12-01');
    render(<Harness />);
    await tutorial();
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(await screen.findByRole('heading', { name: 'Day 11 of your cycle' })).toBeInTheDocument();
  });
});
