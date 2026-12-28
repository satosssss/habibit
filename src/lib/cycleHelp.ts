'use client';

/**
 * Whether the cycle tutorial has been shown on this device (cycle tracker
 * spec, 2026-12-13 amendment). Device-local like the on/off switch, with a
 * session fallback so blocked storage does not reopen it on every visit.
 */
export const HELP_KEY = 'habibit:cycle-help';

let memory = false;

export function hasSeenCycleHelp(): boolean {
  try {
    return localStorage.getItem(HELP_KEY) === 'seen' || memory;
  } catch {
    return memory;
  }
}

export function markCycleHelpSeen(): void {
  memory = true;
  try { localStorage.setItem(HELP_KEY, 'seen'); } catch { /* blocked: the session value still applies */ }
}

/** Tests only: clears the session fallback. */
export function resetCycleHelpMemory(): void {
  memory = false;
}
