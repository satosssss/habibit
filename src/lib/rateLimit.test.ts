import { describe, expect, it } from 'vitest';
import { createRateLimiter } from './rateLimit';

const HOUR = 60 * 60 * 1000;

describe('createRateLimiter', () => {
  it('allows up to the limit inside the window, then refuses', () => {
    const limiter = createRateLimiter(HOUR);
    for (let i = 0; i < 3; i += 1) expect(limiter.tryConsume([{ key: 'a', limit: 3 }], 1_000 + i)).toBe(true);
    expect(limiter.tryConsume([{ key: 'a', limit: 3 }], 2_000)).toBe(false);
  });

  it('lets the oldest use expire out of the window', () => {
    const limiter = createRateLimiter(HOUR);
    limiter.tryConsume([{ key: 'a', limit: 1 }], 0);
    expect(limiter.tryConsume([{ key: 'a', limit: 1 }], HOUR - 1)).toBe(false);
    expect(limiter.tryConsume([{ key: 'a', limit: 1 }], HOUR)).toBe(true);
  });

  it('keeps keys independent', () => {
    const limiter = createRateLimiter(HOUR);
    limiter.tryConsume([{ key: 'a', limit: 1 }], 0);
    expect(limiter.tryConsume([{ key: 'b', limit: 1 }], 1)).toBe(true);
  });

  it('is all-or-nothing: a refused attempt records nothing on any key', () => {
    const limiter = createRateLimiter(HOUR);
    limiter.tryConsume([{ key: 'global', limit: 1 }], 0);
    // 'user' is fresh but 'global' is full: refused, and 'user' must stay unspent.
    expect(limiter.tryConsume([{ key: 'user', limit: 1 }, { key: 'global', limit: 1 }], 1)).toBe(false);
    expect(limiter.tryConsume([{ key: 'user', limit: 1 }], 2)).toBe(true);
  });

  it('a successful attempt is recorded on every key it names', () => {
    const limiter = createRateLimiter(HOUR);
    expect(limiter.tryConsume([{ key: 'user', limit: 5 }, { key: 'global', limit: 1 }], 0)).toBe(true);
    expect(limiter.tryConsume([{ key: 'other', limit: 5 }, { key: 'global', limit: 1 }], 1)).toBe(false);
  });

  it('drops expired keys so memory stays bounded', () => {
    const limiter = createRateLimiter(HOUR, { sweepAt: 10, maxKeys: 1_000 });
    for (let i = 0; i < 30; i += 1) limiter.tryConsume([{ key: `k${i}`, limit: 1 }], 0);
    expect(limiter.size()).toBe(30);
    limiter.tryConsume([{ key: 'late', limit: 1 }], 2 * HOUR);
    expect(limiter.size()).toBe(1);
  });

  it('never grows past maxKeys even when every key is still live, evicting the oldest first', () => {
    const limiter = createRateLimiter(HOUR, { sweepAt: 10, maxKeys: 20 });
    for (let i = 0; i < 100; i += 1) limiter.tryConsume([{ key: `k${i}`, limit: 1 }], i);
    expect(limiter.size()).toBeLessThanOrEqual(20);
    // the oldest key was evicted, so it can be used again; the newest is still limited
    expect(limiter.tryConsume([{ key: 'k0', limit: 1 }], 200)).toBe(true);
    expect(limiter.tryConsume([{ key: 'k99', limit: 1 }], 201)).toBe(false);
  });

  it('rejects a call with no checks as allowed without recording anything', () => {
    const limiter = createRateLimiter(HOUR);
    expect(limiter.tryConsume([], 0)).toBe(true);
    expect(limiter.size()).toBe(0);
  });
});
