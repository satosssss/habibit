import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CYCLE_KEY, isCycleEnabled, setCycleEnabled, useCycleEnabled } from './cycleSetting';

afterEach(() => { localStorage.clear(); setCycleEnabled(false); vi.restoreAllMocks(); });

describe('cycle tracking switch', () => {
  it('is off by default', () => {
    localStorage.clear();
    expect(isCycleEnabled()).toBe(false);
  });

  it('is stored on this device only', () => {
    setCycleEnabled(true);
    expect(localStorage.getItem(CYCLE_KEY)).toBe('on');
    expect(isCycleEnabled()).toBe(true);
    setCycleEnabled(false);
    expect(localStorage.getItem(CYCLE_KEY)).toBeNull();
    expect(isCycleEnabled()).toBe(false);
  });

  it('treats any other stored value as off', () => {
    localStorage.setItem(CYCLE_KEY, 'true');
    expect(isCycleEnabled()).toBe(false);
  });

  it('still works for the session when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    setCycleEnabled(true);
    expect(isCycleEnabled()).toBe(true);
  });

  it('updates every subscriber when it changes', () => {
    const { result } = renderHook(() => useCycleEnabled());
    expect(result.current).toBe(false);
    act(() => setCycleEnabled(true));
    expect(result.current).toBe(true);
    act(() => setCycleEnabled(false));
    expect(result.current).toBe(false);
  });

  it('follows a change made in another tab', () => {
    const { result } = renderHook(() => useCycleEnabled());
    act(() => {
      localStorage.setItem(CYCLE_KEY, 'on');
      window.dispatchEvent(new StorageEvent('storage', { key: CYCLE_KEY }));
    });
    expect(result.current).toBe(true);
  });
});
