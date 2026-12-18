import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Surface tokens (muted, panel, line, glass-*) are fills and borders. Used as a
 * text colour they come out near-invisible on a card; that bug shipped once in
 * the badge toast. Text must use fg, subtle, accent-ink or on-accent.
 */
const src = dirname(fileURLToPath(import.meta.url));

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(tsx|ts)$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });
}

describe('colour token usage', () => {
  const files = sourceFiles(src);
  const SURFACE_AS_TEXT = /(?:^|[\s"'`:])(?:hover:|focus:|dark:)*text-\[var\(--(?:color-(?:muted|muted-hover|panel|line|bg)|glass-[a-z-]+)\)\]/;

  it('scans a meaningful number of files', () => {
    expect(files.length).toBeGreaterThan(50);
  });

  it('never uses a surface token as a text colour', () => {
    const offenders = files.flatMap((file) =>
      readFileSync(file, 'utf8').split('\n')
        .map((line, index) => ({ line, index }))
        .filter(({ line }) => SURFACE_AS_TEXT.test(line))
        .map(({ index }) => `${file.replace(src, 'src')}:${index + 1}`));
    expect(offenders).toEqual([]);
  });

  it('the pattern catches the bug it was written for', () => {
    expect(SURFACE_AS_TEXT.test('className="text-[var(--color-muted)]"')).toBe(true);
    expect(SURFACE_AS_TEXT.test('className="x hover:text-[var(--color-muted-hover)]"')).toBe(true);
    expect(SURFACE_AS_TEXT.test('className="text-[var(--color-subtle)]"')).toBe(false);
    expect(SURFACE_AS_TEXT.test('className="bg-[var(--color-muted)]"')).toBe(false);
  });

  it('error text uses the danger token, never Tailwind red-500 (3.8:1 on white, fails AA)', () => {
    const offenders = files.flatMap((file) =>
      readFileSync(file, 'utf8').split('\n')
        .map((line, index) => ({ line, index }))
        .filter(({ line }) => /text-red-500/.test(line))
        .map(({ index }) => `${file.replace(src, 'src')}:${index + 1}`));
    expect(offenders).toEqual([]);
  });
});
