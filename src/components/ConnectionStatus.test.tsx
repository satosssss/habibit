import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConnectionStatus } from './ConnectionStatus';

function setOnline(value: boolean) {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => value });
}
function go(value: boolean) {
  act(() => {
    setOnline(value);
    window.dispatchEvent(new Event(value ? 'online' : 'offline'));
  });
}

beforeEach(() => { setOnline(true); });
afterEach(() => { vi.useRealTimers(); setOnline(true); });

describe('ConnectionStatus', () => {
  it('keeps a polite live region mounted but empty while online', () => {
    render(<ConnectionStatus />);
    const region = screen.getByRole('status');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(region).toBeEmptyDOMElement();
  });

  it('says changes are saved on the device when the browser goes offline', () => {
    render(<ConnectionStatus />);
    go(false);
    expect(screen.getByRole('status')).toHaveTextContent(/offline/i);
    expect(screen.getByRole('status')).toHaveTextContent(/saved on this device/i);
  });

  it('starts in the offline state when the page loads offline', () => {
    setOnline(false);
    render(<ConnectionStatus />);
    expect(screen.getByRole('status')).toHaveTextContent(/offline/i);
  });

  it('confirms "Back online" briefly, then clears', () => {
    vi.useFakeTimers();
    render(<ConnectionStatus />);
    go(false);
    go(true);
    expect(screen.getByRole('status')).toHaveTextContent(/back online/i);
    act(() => { vi.advanceTimersByTime(3100); });
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('shows nothing extra when it was never offline', () => {
    vi.useFakeTimers();
    render(<ConnectionStatus />);
    go(true);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('going offline again during the confirmation shows Offline, not a stale confirmation', () => {
    vi.useFakeTimers();
    render(<ConnectionStatus />);
    go(false);
    go(true);
    go(false);
    const region = screen.getByRole('status');
    expect(region).toHaveTextContent(/offline/i);
    expect(region).not.toHaveTextContent(/back online/i);
    act(() => { vi.advanceTimersByTime(5000); });
    expect(screen.getByRole('status')).toHaveTextContent(/offline/i);
  });

  it('removes its listeners on unmount', () => {
    const remove = vi.spyOn(window, 'removeEventListener');
    const { unmount } = render(<ConnectionStatus />);
    unmount();
    const removed = remove.mock.calls.map(([type]) => type);
    expect(removed).toContain('online');
    expect(removed).toContain('offline');
  });
});
