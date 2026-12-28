import { describe, expect, it } from 'vitest';
import { plural } from './plural';

describe('plural', () => {
  it('uses the singular only for exactly 1', () => {
    expect(plural(1, 'day')).toBe('1 day');
    expect(plural(0, 'day')).toBe('0 days');
    expect(plural(2, 'cycle')).toBe('2 cycles');
    expect(plural(-1, 'day')).toBe('-1 days');
  });
});
