import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Optional sign-in spec O1. Nothing may force a visitor to sign in: no
 * middleware, and no `authorized` callback that a future middleware could use.
 * These are text pins because the failure mode (every page redirecting to
 * /login) is invisible to component tests.
 */
const src = dirname(fileURLToPath(import.meta.url));

describe('no sign-in gate', () => {
  it('has no middleware', () => {
    expect(existsSync(join(src, 'middleware.ts'))).toBe(false);
    expect(existsSync(join(src, '..', 'middleware.ts'))).toBe(false);
  });

  it('has no authorized() callback', () => {
    expect(readFileSync(join(src, 'auth.ts'), 'utf8')).not.toMatch(/authorized\s*\(/);
  });

  it('still exposes the optional sign-in (Google provider + /login page)', () => {
    expect(readFileSync(join(src, 'auth.ts'), 'utf8')).toContain('Google');
    expect(existsSync(join(src, 'app', 'login', 'page.tsx'))).toBe(true);
  });
});
