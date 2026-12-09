import { render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ServiceWorkerRegistrar } from './ServiceWorkerRegistrar';

const postMessage = vi.fn();
const register = vi.fn();

function stubServiceWorker() {
  register.mockResolvedValue({});
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: { register, ready: Promise.resolve({ active: { postMessage } }) },
  });
}

beforeEach(() => {
  postMessage.mockClear();
  register.mockClear();
  sessionStorage.clear();
  window.history.pushState({}, '', '/home');
  stubServiceWorker();
});
afterEach(() => {
  vi.unstubAllEnvs();
  Reflect.deleteProperty(navigator, 'serviceWorker');
});

describe('ServiceWorkerRegistrar', () => {
  it('does nothing outside production (a dev worker would cache stale chunks)', () => {
    vi.stubEnv('NODE_ENV', 'development');
    render(<ServiceWorkerRegistrar />);
    expect(register).not.toHaveBeenCalled();
  });

  it('registers the worker in production and asks it to warm the app pages', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    render(<ServiceWorkerRegistrar />);
    await waitFor(() => expect(postMessage).toHaveBeenCalledTimes(1));
    expect(register).toHaveBeenCalledWith('/sw.js');
    expect(postMessage.mock.calls[0][0]).toMatchObject({ type: 'warm-pages' });
  });

  it('registers on the login page but never warms from there (nothing is signed in)', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    window.history.pushState({}, '', '/login');
    render(<ServiceWorkerRegistrar />);
    await waitFor(() => expect(register).toHaveBeenCalled());
    await Promise.resolve();
    expect(postMessage).not.toHaveBeenCalled();
  });

  it('swallows a failed registration', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    register.mockRejectedValue(new Error('blocked'));
    expect(() => render(<ServiceWorkerRegistrar />)).not.toThrow();
    await waitFor(() => expect(register).toHaveBeenCalled());
    expect(postMessage).not.toHaveBeenCalled();
  });
});
