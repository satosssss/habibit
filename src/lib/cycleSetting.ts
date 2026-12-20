'use client';
import { useSyncExternalStore } from 'react';

/**
 * The cycle tracker's on/off switch (cycle tracker spec). Device-local, like
 * the theme, and deliberately not in the profile: profile answers feed the AI
 * route and will sync, and this choice must do neither.
 */
export const CYCLE_KEY = 'habibit:cycle';
const EVENT = 'habibit:cycle-change';

// Session fallback when localStorage is blocked (private mode, locked profile).
let memory: boolean | null = null;

export function isCycleEnabled(): boolean {
  try {
    return localStorage.getItem(CYCLE_KEY) === 'on';
  } catch {
    return memory ?? false;
  }
}

export function setCycleEnabled(on: boolean): void {
  memory = on;
  try {
    if (on) localStorage.setItem(CYCLE_KEY, 'on');
    else localStorage.removeItem(CYCLE_KEY);
  } catch { /* blocked: the session value above still applies */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => { if (e.key === CYCLE_KEY || e.key === null) onChange(); };
  window.addEventListener(EVENT, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

/** False on the server and during hydration, then the stored value. */
export function useCycleEnabled(): boolean {
  return useSyncExternalStore(subscribe, isCycleEnabled, () => false);
}
