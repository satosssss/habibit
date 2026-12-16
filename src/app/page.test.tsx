import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  redirect: (url: string) => { throw new Error(`NEXT_REDIRECT:${url}`); },
}));

import Page from './page';

describe('/ (optional sign-in spec O2)', () => {
  it('redirects to /welcome, which sends a new visitor to onboarding and a returning one to /home', () => {
    expect(() => Page()).toThrow('NEXT_REDIRECT:/welcome');
  });
});
