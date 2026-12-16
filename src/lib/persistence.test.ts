import { afterEach, describe, expect, it, vi } from 'vitest';
import { requestPersistentStorage } from './persistence';

afterEach(() => { vi.unstubAllGlobals(); });

function stubStorage(storage: unknown) {
  Object.defineProperty(navigator, 'storage', { configurable: true, value: storage });
}

describe('requestPersistentStorage', () => {
  it('asks the browser to keep this site’s data and reports the answer', async () => {
    const persist = vi.fn(async () => true);
    stubStorage({ persist, persisted: async () => false });
    expect(await requestPersistentStorage()).toBe(true);
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it('does not ask again when storage is already persistent', async () => {
    const persist = vi.fn(async () => true);
    stubStorage({ persist, persisted: async () => true });
    expect(await requestPersistentStorage()).toBe(true);
    expect(persist).not.toHaveBeenCalled();
  });

  it('reports false when the browser declines', async () => {
    stubStorage({ persist: async () => false, persisted: async () => false });
    expect(await requestPersistentStorage()).toBe(false);
  });

  it('reports false, quietly, where the Storage API is missing', async () => {
    stubStorage(undefined);
    expect(await requestPersistentStorage()).toBe(false);
  });

  it('reports false, quietly, when the browser throws', async () => {
    stubStorage({ persist: async () => { throw new Error('denied'); }, persisted: async () => false });
    expect(await requestPersistentStorage()).toBe(false);
  });
});
