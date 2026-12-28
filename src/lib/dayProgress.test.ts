import { describe, expect, it } from 'vitest';
import { dayProgress, progressDash } from './dayProgress';

describe('dayProgress', () => {
  it('no habits scheduled is "none", never a division by zero', () => {
    expect(dayProgress(0, 0)).toEqual({ state: 'none', ratio: 0 });
    expect(dayProgress(3, 0)).toEqual({ state: 'none', ratio: 0 });         // bonus completions don't make a day "in progress"
  });

  it('scheduled but nothing done is "empty"', () => {
    expect(dayProgress(0, 4)).toEqual({ state: 'empty', ratio: 0 });
  });

  it('some of them done is "partial", with the exact ratio', () => {
    expect(dayProgress(1, 4)).toEqual({ state: 'partial', ratio: 0.25 });
    expect(dayProgress(2, 3).ratio).toBeCloseTo(2 / 3, 10);
    expect(dayProgress(99, 100)).toMatchObject({ state: 'partial' });       // 99% is not complete
  });

  it('all of them done is "complete" at exactly 1', () => {
    expect(dayProgress(4, 4)).toEqual({ state: 'complete', ratio: 1 });
    expect(dayProgress(1, 1)).toEqual({ state: 'complete', ratio: 1 });
  });

  it('more done than scheduled still reads as complete, never above 100%', () => {
    expect(dayProgress(5, 4)).toEqual({ state: 'complete', ratio: 1 });
  });

  it('garbage in gives a safe neutral answer, never NaN', () => {
    for (const [done, due] of [[Number.NaN, 4], [2, Number.NaN], [-3, 4], [2, -4], [Infinity, 4], [2, Infinity], [Number.NaN, Number.NaN]]) {
      const out = dayProgress(done, due);
      expect(Number.isFinite(out.ratio)).toBe(true);
      expect(out.ratio).toBeGreaterThanOrEqual(0);
      expect(out.ratio).toBeLessThanOrEqual(1);
    }
    expect(dayProgress(-3, 4)).toEqual({ state: 'empty', ratio: 0 });
    expect(dayProgress(2, -4)).toEqual({ state: 'none', ratio: 0 });
  });
});

describe('progressDash', () => {
  it('is the drawn length and the gap, out of a perimeter normalised to 100', () => {
    expect(progressDash(0)).toBe('0 100');
    expect(progressDash(0.25)).toBe('25 75');
    expect(progressDash(1)).toBe('100 0');
  });

  it('rounds to two decimals so the attribute stays short and stable', () => {
    expect(progressDash(1 / 3)).toBe('33.33 66.67');
    expect(progressDash(2 / 3)).toBe('66.67 33.33');
  });

  it('clamps out-of-range and non-finite input', () => {
    expect(progressDash(-1)).toBe('0 100');
    expect(progressDash(7)).toBe('100 0');
    expect(progressDash(Number.NaN)).toBe('0 100');
  });
});
