import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAll, putEntry, putHabit } from './repo';
import * as repo from './repo';
import { useEntriesRange } from './useEntriesRange';
import type { Habit } from './types';

vi.mock('./repo', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./repo')>();
  return { ...actual, loadRange: vi.fn(actual.loadRange) };
});

const habit: Habit = {
  id: 'h1', name: 'Read', icon: 'target', color: '#6366f1', category: 'Morning', intention: 'Do Hard Things',
  type: 'boolean', target: 1, unit: '', frequency: [0, 1, 2, 3, 4, 5, 6], order: 0, createdAt: 1,
};
const WAIT = { timeout: 5000 } as const;
const loadRange = repo.loadRange as unknown as ReturnType<typeof vi.fn>;
const calls = () => loadRange.mock.calls.map(([from, to]) => `${from}..${to}`);

beforeEach(async () => { await clearAll(); await putHabit(habit); loadRange.mockClear(); });

describe('useEntriesRange', () => {
  it('returns undefined first, then every entry in the range in date order, today included', async () => {
    for (const date of ['2026-12-27', '2026-12-10', '2026-12-28', '2026-11-01']) await putEntry('h1', date, 1);
    await putEntry('h1', '2026-12-29', 1);                        // after `to`: never included
    loadRange.mockClear();
    const { result } = renderHook(() => useEntriesRange('2026-12-01', '2026-12-28'));
    expect(result.current).toBeUndefined();
    await waitFor(() => expect(result.current).toBeDefined(), WAIT);
    expect(result.current!.map((e) => e.date)).toEqual(['2026-12-10', '2026-12-27', '2026-12-28']);
  });

  it('reads the past once and today separately', async () => {
    renderHook(() => useEntriesRange('2026-12-01', '2026-12-28'));
    await waitFor(() => expect(calls().length).toBeGreaterThanOrEqual(2), WAIT);
    expect(calls().sort()).toEqual(['2026-12-01..2026-12-27', '2026-12-28..2026-12-28']);
  });

  it('a write to today re-reads only today, never the history before it', async () => {
    const { result } = renderHook(() => useEntriesRange('2026-12-01', '2026-12-28'));
    await waitFor(() => expect(result.current).toBeDefined(), WAIT);
    loadRange.mockClear();
    await act(async () => { await putEntry('h1', '2026-12-28', 1); });
    await waitFor(() => expect(result.current?.map((e) => e.date)).toEqual(['2026-12-28']), WAIT);
    expect(calls()).toEqual(['2026-12-28..2026-12-28']);
  });

  it('an edit to an earlier day re-reads the history and shows the change', async () => {
    const { result } = renderHook(() => useEntriesRange('2026-12-01', '2026-12-28'));
    await waitFor(() => expect(result.current).toBeDefined(), WAIT);
    loadRange.mockClear();
    await act(async () => { await putEntry('h1', '2026-12-10', 1); });
    await waitFor(() => expect(result.current?.map((e) => e.date)).toEqual(['2026-12-10']), WAIT);
    expect(calls()).toContain('2026-12-01..2026-12-27');
  });

  it('a write outside the range changes nothing and reads nothing', async () => {
    const { result } = renderHook(() => useEntriesRange('2026-12-01', '2026-12-28'));
    await waitFor(() => expect(result.current).toBeDefined(), WAIT);
    loadRange.mockClear();
    await act(async () => { await putEntry('h1', '2026-11-15', 1); await putEntry('h1', '2026-12-29', 1); });
    await new Promise((r) => setTimeout(r, 150));
    expect(calls()).toEqual([]);
    expect(result.current).toEqual([]);
  });

  it('works when the range is a single day', async () => {
    await putEntry('h1', '2026-12-28', 1);
    const { result } = renderHook(() => useEntriesRange('2026-12-28', '2026-12-28'));
    await waitFor(() => expect(result.current?.map((e) => e.date)).toEqual(['2026-12-28']), WAIT);
  });

  it('is empty, not an error, when the start is after the end', async () => {
    await putEntry('h1', '2026-12-28', 1);
    const { result } = renderHook(() => useEntriesRange('2026-12-29', '2026-12-28'));
    await waitFor(() => expect(result.current).toEqual([]), WAIT);
  });

  it('follows the end date when the day rolls over', async () => {
    await putEntry('h1', '2026-12-28', 1);
    await putEntry('h1', '2026-12-29', 1);
    const { result, rerender } = renderHook(({ to }) => useEntriesRange('2026-12-01', to), { initialProps: { to: '2026-12-28' } });
    await waitFor(() => expect(result.current?.map((e) => e.date)).toEqual(['2026-12-28']), WAIT);
    rerender({ to: '2026-12-29' });
    await waitFor(() => expect(result.current?.map((e) => e.date)).toEqual(['2026-12-28', '2026-12-29']), WAIT);
  });
});
