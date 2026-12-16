import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  OFFLINE_ROUTES,
  offlineWarmPaths,
  warmOfflinePages,
} from './offlineCache';

function fakeRegistration(active: { postMessage: (m: unknown) => void } | null) {
  return { active } as unknown as ServiceWorkerRegistration;
}

beforeEach(() => { sessionStorage.clear(); });
afterEach(() => { vi.unstubAllGlobals(); });

describe('offlineWarmPaths', () => {
  it('lists every app screen plus the seven days of the Home date strip', () => {
    const paths = offlineWarmPaths('2026-03-10');
    for (const route of OFFLINE_ROUTES) expect(paths).toContain(route);
    expect(paths.filter((p) => p.startsWith('/today/'))).toEqual([
      '/today/2026-03-05', '/today/2026-03-06', '/today/2026-03-07', '/today/2026-03-08',
      '/today/2026-03-09', '/today/2026-03-10', '/today/2026-03-11',
    ]);
  });

  it('includes /welcome and /onboarding so a first visit that goes offline mid-setup still works', () => {
    const paths = offlineWarmPaths('2026-03-10');
    expect(paths).toContain('/welcome');
    expect(paths).toContain('/onboarding');
  });

  it('never asks to cache the login page, API routes or redirect-only routes', () => {
    const paths = offlineWarmPaths('2026-03-10');
    expect(paths).not.toContain('/login');
    expect(paths).not.toContain('/stats');
    expect(paths).not.toContain('/today');
    expect(paths.some((p) => p.startsWith('/api'))).toBe(false);
  });
});

describe('warmOfflinePages', () => {
  it('posts the warm message to the active worker once per day per tab session', () => {
    const postMessage = vi.fn();
    warmOfflinePages(fakeRegistration({ postMessage }), '2026-03-10');
    warmOfflinePages(fakeRegistration({ postMessage }), '2026-03-10');
    expect(postMessage).toHaveBeenCalledTimes(1);
    expect(postMessage).toHaveBeenCalledWith({
      type: 'warm-pages',
      paths: offlineWarmPaths('2026-03-10'),
    });
  });

  it('warms again when the day changes', () => {
    const postMessage = vi.fn();
    warmOfflinePages(fakeRegistration({ postMessage }), '2026-03-10');
    warmOfflinePages(fakeRegistration({ postMessage }), '2026-03-11');
    expect(postMessage).toHaveBeenCalledTimes(2);
  });

  it('does nothing, and does not mark the session warmed, when no worker is active yet', () => {
    const postMessage = vi.fn();
    warmOfflinePages(fakeRegistration(null), '2026-03-10');
    warmOfflinePages(fakeRegistration({ postMessage }), '2026-03-10');
    expect(postMessage).toHaveBeenCalledTimes(1);
  });
});
