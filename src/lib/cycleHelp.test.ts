import { afterEach, describe, expect, it, vi } from 'vitest';
import { HELP_KEY, hasSeenCycleHelp, markCycleHelpSeen, resetCycleHelpMemory } from './cycleHelp';

afterEach(() => { localStorage.clear(); resetCycleHelpMemory(); vi.restoreAllMocks(); });

describe('cycle tutorial seen flag', () => {
  it('starts unseen', () => {
    expect(hasSeenCycleHelp()).toBe(false);
  });

  it('is remembered on this device', () => {
    markCycleHelpSeen();
    expect(localStorage.getItem(HELP_KEY)).toBe('seen');
    expect(hasSeenCycleHelp()).toBe(true);
  });

  it('ignores any other stored value', () => {
    localStorage.setItem(HELP_KEY, 'yes');
    expect(hasSeenCycleHelp()).toBe(false);
  });

  it('still remembers for the session when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(hasSeenCycleHelp()).toBe(false);
    markCycleHelpSeen();
    expect(hasSeenCycleHelp()).toBe(true);
  });

  it('still remembers for the session when storage can be read but not written', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    markCycleHelpSeen();
    expect(localStorage.getItem(HELP_KEY)).toBeNull();
    expect(hasSeenCycleHelp()).toBe(true);
  });
});
