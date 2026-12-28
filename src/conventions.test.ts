import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Project conventions that are cheap to break by accident and expensive to notice later.
 * Each rule says why it exists; a failure here means "use the shared way", not "edit this test".
 */
const ROOT = join(__dirname);
const read = (dir: string) => readdirSync(join(ROOT, dir))
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f))
  .map((f) => ({ file: `${dir}/${f}`, text: readFileSync(join(ROOT, dir, f), 'utf8') }));
const components = read('components');

describe('conventions', () => {
  it('long histories load through useEntriesRange, never one query over the whole range', () => {
    // One query from allTimeStart to today re-reads every entry on every tap
    // (5 years of data: 277 ms per tap instead of 109 ms; see docs/PERF.md).
    const offenders = components.filter((c) => /loadRange\(\s*allTimeStart/.test(c.text)).map((c) => c.file);
    expect(offenders).toEqual([]);
  });

  it('components never read or write tables; only the repos do (the nav shell may open the database)', () => {
    const offenders = components
      .filter((c) => /from '@\/lib\/db'|from 'dexie'/.test(c.text) && c.file !== 'components/NavShell.tsx')
      .map((c) => c.file);
    expect(offenders).toEqual([]);
    const nav = components.find((c) => c.file === 'components/NavShell.tsx')!;
    expect(nav.text).not.toMatch(/\bdb\.(habits|entries|challenges|badges|profile|cycleDays)\b/);
  });

  it('section labels use the shared .eyebrow class instead of repeating its utilities', () => {
    const offenders = components.filter((c) => c.text.includes('uppercase tracking-widest')).map((c) => c.file);
    expect(offenders).toEqual([]);
  });

  it('colours come from the theme variables: no raw hex or rgba in a component except the pinned exceptions', () => {
    // Exceptions: the timer's fixed dark surface, the sheet's fallback colours, and a habit's default colour (data).
    const allowed = new Set(['components/TimerModal.tsx', 'components/Sheet.tsx', 'components/HabitsPanel.tsx']);
    const offenders = components
      .filter((c) => !allowed.has(c.file) && /#[0-9a-fA-F]{6}\b|rgba?\(/.test(c.text.replace(/shadow-\[[^\]]*\]/g, '')))
      .map((c) => c.file);
    expect(offenders).toEqual([]);
  });
});
