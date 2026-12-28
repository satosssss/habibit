import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { act } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAll } from '@/lib/repo';
import { getCycleDay, saveCycleDay } from '@/lib/cycleRepo';
import { dismissCompletionToast, runToastUndo, useToast } from '@/lib/completionToast';
import type { CycleDay } from '@/lib/cycle';
import { CycleDaySheet } from './CycleDaySheet';

const TODAY = '2026-12-11';
let toast: ReturnType<typeof useToast> = null;
function ToastProbe() { toast = useToast(); return null; }

beforeEach(async () => { await clearAll(); dismissCompletionToast(); toast = null; });

function open(day?: CycleDay, date = TODAY) {
  const onClose = vi.fn();
  render(<><ToastProbe /><CycleDaySheet date={date} day={day} today={TODAY} open onClose={onClose} /></>);
  return onClose;
}
const groupOf = (name: string) => within(screen.getByRole('group', { name }));

describe('CycleDaySheet', () => {
  it('shows the day, the three groups and one Save', () => {
    open();
    expect(screen.getByRole('dialog')).toHaveTextContent('Friday, December 11');
    expect(groupOf('Period').getAllByRole('button').map((b) => b.textContent))
      .toEqual(['None', 'Spotting', 'Light', 'Medium', 'Heavy']);
    expect(groupOf('Mood').getAllByRole('button').map((b) => b.textContent))
      .toEqual(['Great', 'Good', 'Okay', 'Low', 'Rough']);
    expect(groupOf('Feelings').getAllByRole('button')).toHaveLength(10);
    expect(screen.getAllByRole('button', { name: 'Save' })).toHaveLength(1);
    expect(groupOf('Period').getByRole('button', { name: 'None' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('starts from what is stored', () => {
    open({ date: TODAY, flow: 'heavy', mood: 2, tags: ['cramps'], updatedAt: 1 });
    expect(groupOf('Period').getByRole('button', { name: 'Heavy' })).toHaveAttribute('aria-pressed', 'true');
    expect(groupOf('Mood').getByRole('button', { name: 'Low' })).toHaveAttribute('aria-pressed', 'true');
    expect(groupOf('Feelings').getByRole('button', { name: 'Cramps' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('saves flow, mood and feelings together, closes, and offers Undo', async () => {
    const onClose = open();
    fireEvent.click(groupOf('Period').getByRole('button', { name: 'Medium' }));
    fireEvent.click(groupOf('Mood').getByRole('button', { name: 'Good' }));
    fireEvent.click(groupOf('Feelings').getByRole('button', { name: 'Tired' }));
    fireEvent.click(groupOf('Feelings').getByRole('button', { name: 'Cramps' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(await getCycleDay(TODAY)).toMatchObject({ flow: 'medium', mood: 4, tags: ['cramps', 'tired'] });
    expect(toast?.message).toBe('Saved Dec 11.');
    expect(toast?.undo).toBeTypeOf('function');
    await act(async () => { runToastUndo(); await new Promise((r) => setTimeout(r, 50)); });
    expect(await getCycleDay(TODAY)).toBeUndefined();
  });

  it('tapping a selected mood or feeling again clears it', async () => {
    open({ date: TODAY, mood: 3, tags: ['sad'], updatedAt: 1 });
    fireEvent.click(groupOf('Mood').getByRole('button', { name: 'Okay' }));
    fireEvent.click(groupOf('Feelings').getByRole('button', { name: 'Sad' }));
    expect(groupOf('Mood').getByRole('button', { name: 'Okay' })).toHaveAttribute('aria-pressed', 'false');
    expect(groupOf('Feelings').getByRole('button', { name: 'Sad' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('clearing everything deletes the day, and Undo brings it back', async () => {
    const stored = (await saveCycleDay({ date: TODAY, flow: 'light' }, TODAY)).after!;
    open(stored);
    fireEvent.click(groupOf('Period').getByRole('button', { name: 'None' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(toast?.message).toBe('Cleared Dec 11.'));
    expect(await getCycleDay(TODAY)).toBeUndefined();
    await act(async () => { runToastUndo(); await new Promise((r) => setTimeout(r, 50)); });
    expect(await getCycleDay(TODAY)).toEqual(stored);
  });

  it('keeps the sheet open with a message when the save is rejected', async () => {
    const onClose = open(undefined, '2026-12-12');
    fireEvent.click(groupOf('Period').getByRole('button', { name: 'Light' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("You can't log a day that hasn't happened yet.");
    expect(onClose).not.toHaveBeenCalled();
    expect(toast).toBeNull();
  });
});
