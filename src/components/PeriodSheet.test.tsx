import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { act } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAll } from '@/lib/repo';
import { dismissCompletionToast, runToastUndo, useToast } from '@/lib/completionToast';
import { countCycleDays, getCycleDay, listCycleDays, saveCycleDay } from '@/lib/cycleRepo';
import type { Run } from '@/lib/cycle';
import { PeriodSheet } from './PeriodSheet';

const TODAY = '2026-12-11';
let toast: ReturnType<typeof useToast> = null;
function Probe() { toast = useToast(); return null; }

beforeEach(async () => { await clearAll(); dismissCompletionToast(); toast = null; });

function open(runs: Run[] = [], usualPeriod = 5) {
  const onClose = vi.fn();
  render(<><Probe /><PeriodSheet open today={TODAY} runs={runs} usualPeriod={usualPeriod} onClose={onClose} /></>);
  return onClose;
}
const days = () => Number((screen.getByTestId('period-days')).textContent);
const group = (name: string) => within(screen.getByRole('group', { name }));

describe('PeriodSheet', () => {
  it('opens ready to save: started today, 1 day, medium', () => {
    open();
    expect(screen.getByRole('dialog', { name: 'Log a period' })).toBeInTheDocument();
    expect(group('When did it start?').getByRole('button', { name: 'Today' })).toHaveAttribute('aria-pressed', 'true');
    expect(days()).toBe(1);
    expect(group('Flow').getByRole('button', { name: 'Medium' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('period-summary')).toHaveTextContent('Logs Dec 11 (1 day).');
    expect(screen.getAllByRole('button', { name: 'Save period' })).toHaveLength(1);
  });

  it('defaults the length to her usual period when the start is in the past', () => {
    open([], 4);
    fireEvent.click(group('When did it start?').getByRole('button', { name: 'Yesterday' }));
    expect(days()).toBe(2);                                     // only 2 days have happened since yesterday
    fireEvent.change(screen.getByLabelText('Another date'), { target: { value: '2026-12-01' } });
    expect(days()).toBe(4);
    expect(screen.getByTestId('period-summary')).toHaveTextContent('Logs Dec 1 to Dec 4 (4 days).');
  });

  it('never lets the length pass today or 10 days', () => {
    open();
    fireEvent.click(group('When did it start?').getByRole('button', { name: 'Yesterday' }));
    expect(days()).toBe(2);                                    // yesterday and today: no more room
    expect(screen.getByRole('button', { name: 'More days' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Fewer days' }));
    expect(screen.getByRole('button', { name: 'More days' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'More days' }));
    expect(screen.getByRole('button', { name: 'More days' })).toBeDisabled();
    expect(days()).toBe(2);
    fireEvent.change(screen.getByLabelText('Another date'), { target: { value: '2026-11-01' } });
    for (let i = 0; i < 15; i++) fireEvent.click(screen.getByRole('button', { name: 'More days' }));
    expect(days()).toBe(10);
    expect(screen.getByRole('button', { name: 'More days' })).toBeDisabled();
    for (let i = 0; i < 15; i++) fireEvent.click(screen.getByRole('button', { name: 'Fewer days' }));
    expect(days()).toBe(1);
    expect(screen.getByRole('button', { name: 'Fewer days' })).toBeDisabled();
  });

  it('shrinks the length when a later start leaves less room', () => {
    open();
    fireEvent.change(screen.getByLabelText('Another date'), { target: { value: '2026-12-01' } });
    for (let i = 0; i < 2; i++) fireEvent.click(screen.getByRole('button', { name: 'More days' }));
    expect(days()).toBe(7);
    fireEvent.click(group('When did it start?').getByRole('button', { name: 'Yesterday' }));
    expect(days()).toBe(2);
  });

  it('saves the whole range with the chosen flow, closes, and one Undo removes it', async () => {
    const onClose = open();
    fireEvent.change(screen.getByLabelText('Another date'), { target: { value: '2026-12-05' } });
    expect(days()).toBe(5);
    fireEvent.click(group('Flow').getByRole('button', { name: 'Heavy' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save period' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect((await listCycleDays()).map((d) => [d.date, d.flow])).toEqual([
      ['2026-12-05', 'heavy'], ['2026-12-06', 'heavy'], ['2026-12-07', 'heavy'], ['2026-12-08', 'heavy'], ['2026-12-09', 'heavy'],
    ]);
    expect(toast?.message).toBe('Period logged, Dec 5 to Dec 9.');
    await act(async () => { runToastUndo(); await new Promise((r) => setTimeout(r, 50)); });
    expect(await countCycleDays()).toBe(0);
  });

  it('keeps the mood already logged on a day inside the range', async () => {
    await saveCycleDay({ date: '2026-12-10', mood: 2, tags: ['sad'] }, TODAY);
    const onClose = open();
    fireEvent.click(group('When did it start?').getByRole('button', { name: 'Yesterday' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save period' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(await getCycleDay('2026-12-10')).toMatchObject({ flow: 'medium', mood: 2, tags: ['sad'] });
  });

  it('tells her when the new period joins one she already logged', () => {
    open([{ start: '2026-12-01', end: '2026-12-05' }]);
    fireEvent.change(screen.getByLabelText('Another date'), { target: { value: '2026-12-04' } });
    expect(screen.getByRole('status')).toHaveTextContent('joined into one period');
    expect(screen.getByRole('status')).toHaveTextContent('Dec 1');
  });

  it('tells her when it is close enough to count as the same cycle', () => {
    open([{ start: '2026-11-25', end: '2026-11-29' }]);
    fireEvent.change(screen.getByLabelText('Another date'), { target: { value: '2026-12-05' } });
    expect(screen.getByRole('status')).toHaveTextContent('only 10 days from the period that started Nov 25');
    expect(screen.getByRole('status')).toHaveTextContent('same cycle');
  });

  it('says nothing for a period far from the others', () => {
    open([{ start: '2026-10-01', end: '2026-10-05' }]);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('refuses a cleared date with a message and writes nothing', async () => {
    const onClose = open();
    fireEvent.change(screen.getByLabelText('Another date'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save period' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Pick a day that has already happened.');
    expect(onClose).not.toHaveBeenCalled();
    expect(await countCycleDays()).toBe(0);
  });

  it('refuses a future date typed in', async () => {
    open();
    fireEvent.change(screen.getByLabelText('Another date'), { target: { value: '2026-12-20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save period' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Pick a day that has already happened.');
    expect(await countCycleDays()).toBe(0);
  });

  it('caps the date picker at today', () => {
    open();
    expect(screen.getByLabelText('Another date')).toHaveAttribute('max', TODAY);
  });
});
