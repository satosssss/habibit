import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  celebrateIfCompleted, dismissCompletionToast, holdToast, releaseToast, runToastUndo,
  showUndoToast, useToast,
} from './completionToast';
import type { Habit } from './types';

const qty: Habit = {
  id: 'q1', name: 'Drink Water', icon: 'target', color: '#6366f1', category: 'Health',
  intention: 'Feel Better', type: 'quantity', target: 8, unit: 'cups',
  frequency: [0, 1, 2, 3, 4, 5, 6], order: 0, createdAt: 0,
};

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { act(() => dismissCompletionToast()); vi.useRealTimers(); });

const toast = () => renderHook(() => useToast());

describe('undo toast store (UI refresh)', () => {
  it('celebrates a genuine completion for 2 seconds, with no undo', () => {
    const { result } = toast();
    act(() => celebrateIfCompleted(qty, 0, 8));
    expect(result.current).toMatchObject({ kind: 'celebrate', message: 'Nice work — Drink Water is done!' });
    expect(result.current?.undo).toBeUndefined();
    act(() => { vi.advanceTimersByTime(2100); });
    expect(result.current).toBeNull();
  });

  it('never celebrates an undo, a no-op or an already-done value', () => {
    const { result } = toast();
    act(() => celebrateIfCompleted(qty, 8, 0));
    act(() => celebrateIfCompleted(qty, 3, 3));
    act(() => celebrateIfCompleted(qty, 8, 8));
    expect(result.current).toBeNull();
  });

  it('shows an undo toast for 6 seconds', () => {
    const { result } = toast();
    act(() => showUndoToast('Drink Water: 3/8 cups', vi.fn()));
    expect(result.current).toMatchObject({ kind: 'undo', message: 'Drink Water: 3/8 cups' });
    act(() => { vi.advanceTimersByTime(5900); });
    expect(result.current).not.toBeNull();
    act(() => { vi.advanceTimersByTime(200); });
    expect(result.current).toBeNull();
  });

  it('an undoable completion keeps the celebration kind (and message) but lasts 6 seconds', () => {
    const { result } = toast();
    act(() => showUndoToast('Nice work — Drink Water is done!', vi.fn(), { celebrate: true }));
    expect(result.current?.kind).toBe('celebrate');
    act(() => { vi.advanceTimersByTime(5000); });
    expect(result.current).not.toBeNull();
  });

  it('replaces, never stacks: a new toast restarts the single timer', () => {
    const { result } = toast();
    act(() => showUndoToast('first', vi.fn()));
    act(() => { vi.advanceTimersByTime(4000); });
    act(() => showUndoToast('second', vi.fn()));
    act(() => { vi.advanceTimersByTime(4000); });
    expect(result.current?.message).toBe('second');
    act(() => { vi.advanceTimersByTime(2100); });
    expect(result.current).toBeNull();
  });

  it('runToastUndo calls the undo once, then clears the toast', () => {
    const undo = vi.fn();
    const { result } = toast();
    act(() => showUndoToast('x', undo));
    act(() => runToastUndo());
    act(() => runToastUndo());                       // a second tap does nothing
    expect(undo).toHaveBeenCalledTimes(1);
    expect(result.current).toBeNull();
  });

  it('runToastUndo with no toast, or a toast without undo, is harmless', () => {
    expect(() => act(() => runToastUndo())).not.toThrow();
    act(() => celebrateIfCompleted(qty, 0, 8));
    expect(() => act(() => runToastUndo())).not.toThrow();
  });

  it('a throwing undo does not break the store', () => {
    const { result } = toast();
    act(() => showUndoToast('x', () => { throw new Error('boom'); }));
    expect(() => act(() => runToastUndo())).not.toThrow();
    expect(result.current).toBeNull();
  });

  it('hold pauses the timer and release resumes with the time that was left', () => {
    const { result } = toast();
    act(() => showUndoToast('x', vi.fn()));
    act(() => { vi.advanceTimersByTime(4000); });
    act(() => holdToast());
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(result.current).not.toBeNull();           // held: still there a minute later
    act(() => releaseToast());
    act(() => { vi.advanceTimersByTime(1900); });
    expect(result.current).not.toBeNull();
    act(() => { vi.advanceTimersByTime(200); });
    expect(result.current).toBeNull();               // ~2s remained, not a fresh 6s
  });

  it('release without a hold, or with no toast, does nothing', () => {
    expect(() => act(() => { releaseToast(); holdToast(); releaseToast(); })).not.toThrow();
    const { result } = toast();
    act(() => showUndoToast('x', vi.fn()));
    act(() => releaseToast());
    act(() => { vi.advanceTimersByTime(5900); });
    expect(result.current).not.toBeNull();
  });

  it('dismiss clears the toast and its timer', () => {
    const { result } = toast();
    act(() => showUndoToast('x', vi.fn()));
    act(() => dismissCompletionToast());
    expect(result.current).toBeNull();
    act(() => { vi.advanceTimersByTime(10_000); });
    expect(result.current).toBeNull();
  });
});
