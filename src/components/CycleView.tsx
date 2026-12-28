'use client';
import { CircleHelp } from 'lucide-react';
import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { analyzeCycle, cyclePatterns, isPeriodFlow, periodRuns } from '@/lib/cycle';
import { logPeriodDay } from '@/lib/cycleActions';
import { hasSeenCycleHelp, markCycleHelpSeen } from '@/lib/cycleHelp';
import { listCycleDays } from '@/lib/cycleRepo';
import { addDays, classifyDate, daysBetween, monthGrid, todayKey } from '@/lib/dates';
import { useLiveQuery } from '@/lib/useLiveQuery';
import { CELL, cellLabel, lookOf, MarkIcon } from './cycleCell';
import { CycleDaySheet } from './CycleDaySheet';
import { CycleHelp } from './CycleHelp';
import { CycleLegend } from './CycleLegend';
import { CyclePatterns } from './CyclePatterns';
import { CycleTodayCard, type QuickAction } from './CycleTodayCard';
import { MonthNav, WeekdayHeader, type Cursor } from './MonthNav';
import { PeriodSheet } from './PeriodSheet';

/**
 * Calendar's Cycle view (cycle tracker spec): today's cycle summary, a month
 * of period / fertile / lower-fertility shading with dashed circles where a
 * period is predicted or was expected, the day sheet, and patterns from her
 * own history. Only rendered when cycle tracking is switched on.
 */
export function CycleView({ cursor, setCursor }: { cursor: Cursor; setCursor: Dispatch<SetStateAction<Cursor>> }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const today = todayKey();
  const days = useLiveQuery(() => listCycleDays(), []);
  const byDate = useMemo(() => new Map((days ?? []).map((d) => [d.date, d] as const)), [days]);
  const analysis = useMemo(() => (days ? analyzeCycle(days, today) : undefined), [days, today]);
  const patterns = useMemo(() => (days ? cyclePatterns(days, today) : undefined), [days, today]);
  const grid = useMemo(() => monthGrid(cursor.y, cursor.m + 1), [cursor]);
  const runs = useMemo(() => (days ? periodRuns(days) : []), [days]);
  const [sheetDate, setSheetDate] = useState<string | null>(null);
  const [periodOpen, setPeriodOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // First visit on this device: open the tutorial once. Closing it any way marks it seen.
  useEffect(() => { if (!hasSeenCycleHelp()) setHelpOpen(true); }, []);
  const closeHelp = () => { markCycleHelpSeen(); setHelpOpen(false); };

  if (!mounted || !analysis || !patterns) {
    return <div aria-hidden className="skeleton h-40 w-full rounded-[20px]" />;
  }

  // One tap to log the period without opening the sheet, only when it makes sense today.
  const todayRow = byDate.get(today);
  const yesterdayFlow = byDate.get(addDays(today, -1))?.flow;
  let quick: QuickAction | null = null;
  if (analysis.lastStart && analysis.nextStart && !analysis.stale && !isPeriodFlow(todayRow?.flow)) {
    if (yesterdayFlow && isPeriodFlow(yesterdayFlow)) {
      quick = { label: 'Period continues today', flow: yesterdayFlow as QuickAction['flow'] };
    } else if (daysBetween(today, analysis.nextStart) <= 2) {
      quick = { label: 'Period started today', flow: 'medium' };
    }
  }
  const runQuick = async () => {
    if (!quick || busy) return;
    setBusy(true);
    setError(null);
    try {
      await logPeriodDay(today, quick.flow, todayRow, today, 'Period logged for today.');
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="mb-3 flex justify-end">
        <button type="button" aria-label="Help: how the cycle tracker works" onClick={() => setHelpOpen(true)}
                className="btn-glass flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold">
          <CircleHelp size={16} aria-hidden /> Help
        </button>
      </div>
      <CycleTodayCard analysis={analysis} ready={patterns.ready} today={today} quick={quick} busy={busy} error={error}
                 onQuick={() => void runQuick()} onLog={() => setSheetDate(today)} onStart={() => setPeriodOpen(true)} />

      <section aria-label="Cycle calendar" className="mt-4">
        <MonthNav cursor={cursor} setCursor={setCursor} mounted={mounted} />
        <WeekdayHeader />
        <div className="grid grid-cols-7 justify-items-center gap-1">
          {grid.map((key, i) => {
            if (!key) return <span key={`blank-${i}`} aria-hidden className="h-11 w-11" />;
            const future = classifyDate(key, today) === 'future';
            const mark = analysis.marks.get(key);
            const expected = analysis.expected.get(key);
            const day = byDate.get(key);
            const spotting = day?.flow === 'spotting';
            const logged = !!(day?.mood || day?.tags?.length);
            const label = cellLabel(key, mark, expected, day, future);
            const content = (
              <>
                <span aria-hidden>{Number(key.slice(8))}</span>
                <MarkIcon kind={mark?.kind} spotting={spotting} expected={!!expected} />
                {logged && (
                  <span aria-hidden data-icon="logged"
                        className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-[var(--color-fg)]" />
                )}
              </>
            );
            const look = `${CELL} ${lookOf(mark, expected)}`;
            const attrs = { 'aria-label': label, 'data-mark': mark?.kind ?? 'none', 'data-expected': expected };
            if (future) {
              return (
                <span key={key} aria-disabled="true" {...attrs}
                      className={`${look} ${mark ? '' : 'text-[var(--color-subtle)]'}`}>
                  {content}
                </span>
              );
            }
            return (
              <button key={key} type="button" {...attrs}
                      aria-current={key === today ? 'date' : undefined}
                      onClick={() => setSheetDate(key)}
                      className={`${look} hover:brightness-95${key === today ? ' ring-2 ring-[var(--color-fg)] ring-offset-2 ring-offset-[var(--color-bg)]' : ''}`}>
                {content}
              </button>
            );
          })}
        </div>
        <CycleLegend />
      </section>

      <CyclePatterns patterns={patterns} />

      {sheetDate && (
        <CycleDaySheet date={sheetDate} day={byDate.get(sheetDate)} today={today} open
                       onClose={() => setSheetDate(null)} />
      )}
      <PeriodSheet open={periodOpen} today={today} runs={runs} usualPeriod={analysis.usualPeriod}
                   onClose={() => setPeriodOpen(false)} />
      <CycleHelp open={helpOpen} onClose={closeHelp}
                 onAddPeriods={() => { closeHelp(); setPeriodOpen(true); }} />
    </>
  );
}
