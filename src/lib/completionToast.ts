'use client';
import { useSyncExternalStore } from 'react';
import { isCompleted } from './stats';
import type { Habit } from './types';

/**
 * The one toast slot at the bottom of the app (completion spec A2 R2, extended
 * by the UI refresh with an Undo action). A new toast replaces the visible one
 * and restarts the single timer; toasts never stack.
 *
 *  - `celebrate`: a genuine completion ("Nice work — X is done!").
 *  - `undo`: any other change the person might want back ("Drink Water: 3/8 cups").
 * Either can carry an `undo` action; a celebration without one (timer finish,
 * note screen) stays a short 2-second message.
 */
export type ToastKind = 'celebrate' | 'undo';
export interface ToastState {
  kind: ToastKind;
  message: string;
  undo?: () => void;
}

const CELEBRATE_MS = 2000;
const UNDO_MS = 6000;

let state: ToastState | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let deadline = 0;                       // epoch ms when the current timer fires
let remainingWhenHeld: number | null = null;
const listeners = new Set<() => void>();
const emit = () => { for (const listener of listeners) listener(); };
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

function clearTimer(): void {
  if (timer) { clearTimeout(timer); timer = null; }
}

function start(ms: number): void {
  clearTimer();
  deadline = Date.now() + ms;
  timer = setTimeout(() => { state = null; timer = null; remainingWhenHeld = null; emit(); }, ms);
}

function show(next: ToastState, ms: number): void {
  state = next;
  remainingWhenHeld = null;
  start(ms);
  emit();
}

/**
 * Slice A2 R2: celebrate only a genuine completion transition — never an
 * undo, a no-op rewrite, or an already-done value.
 */
export function celebrateIfCompleted(habit: Habit, before: number, after: number): void {
  if (isCompleted(habit, before) || !isCompleted(habit, after)) return;
  show({ kind: 'celebrate', message: `Nice work — ${habit.name} is done!` }, CELEBRATE_MS);
}

/**
 * A change the person can take back. `celebrate: true` keeps the celebration
 * wording and test id for a completion while still offering Undo.
 */
export function showUndoToast(message: string, undo: () => void, options: { celebrate?: boolean } = {}): void {
  show({ kind: options.celebrate ? 'celebrate' : 'undo', message, undo }, UNDO_MS);
}

/** Runs the toast's undo exactly once and clears the slot. A throwing undo cannot break the store. */
export function runToastUndo(): void {
  const action = state?.undo;
  dismissCompletionToast();
  if (!action) return;
  try { action(); } catch { /* the caller reports its own failures */ }
}

/** Pause the countdown while the person hovers or focuses the toast. */
export function holdToast(): void {
  if (!state || !timer) return;
  remainingWhenHeld = Math.max(0, deadline - Date.now());
  clearTimer();
}

export function releaseToast(): void {
  if (!state || remainingWhenHeld === null) return;
  const left = remainingWhenHeld;
  remainingWhenHeld = null;
  start(left);
}

export function dismissCompletionToast(): void {
  clearTimer();
  remainingWhenHeld = null;
  state = null;
  emit();
}

export function useToast(): ToastState | null {
  return useSyncExternalStore(subscribe, () => state, () => null);
}

/** The celebration message, or null. Kept for callers that only care about completions. */
export function useCompletionToast(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => (state?.kind === 'celebrate' ? state.message : null),
    () => null,
  );
}
