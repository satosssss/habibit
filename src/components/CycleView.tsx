'use client';
import { CircleHelp, Droplet, Egg } from 'lucide-react';
import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import {
  analyzeCycle, cyclePatterns, FEELING_LABELS, FLOW_LABELS, isPeriodFlow, moodLabel, PATTERN_CYCLES,
  periodRuns, PHASE_LABELS, PHASE_NOTES,
  type CycleDay, type DayMark, type Expected, type Feeling, type Flow, type Phase,
} from '@/lib/cycle';
import { logPeriodDay } from '@/lib/cycleActions';
import { hasSeenCycleHelp, markCycleHelpSeen } from '@/lib/cycleHelp';
import { listCycleDays } from '@/lib/cycleRepo';
import { addDays, classifyDate, daysBetween, formatShort, monthGrid, todayKey } from '@/lib/dates';
import { useLiveQuery } from '@/lib/useLiveQuery';
import { CycleDaySheet } from './CycleDaySheet';
import { CycleHelp } from './CycleHelp';
import { labelDate, MonthNav, WeekdayHeader, type Cursor } from './MonthNav';
import { PeriodSheet } from './PeriodSheet';

const DIP: Record<Phase, string> = {
  period: 'during your period',
  follicular: 'in the days after your period',
  fertile: 'around ovulation',
  luteal: 'after ovulation',
  premenstrual: 'in the days before your period',
};

const MARK_TEXT: Record<DayMark['kind'], string> = {
  period: 'period',
  predicted: 'predicted period',
  fertile: 'fertile window, estimate',
  ovulation: 'ovulation, estimate',
  lower: 'lower-fertility estimate',
};
const EXPECTED_TEXT: Record<Expected, string> = {
  pending: 'period expected, not started yet',
  passed: 'period was expected here',
};

// Every cycle day is a 44px circle. A dashed outline always means "a period was predicted or expected here".
const CELL = 'relative flex h-11 w-11 flex-col items-center justify-center gap-0.5 rounded-full text-sm';
const FILL: Record<DayMark['kind'], string> = {
  period: 'bg-[var(--color-accent)] font-bold text-[var(--color-on-accent)]',
  predicted: 'bg-[var(--color-blush)]',
  fertile: 'bg-[var(--color-muted)]',
  ovulation: 'bg-[var(--color-muted)]',
  lower: 'bg-[var(--color-cream)]',
};
const DASHED = 'border-2 border-dashed border-[var(--color-accent-ink)]';
const SOLID_BRAND = 'border-2 border-[var(--color-brand)]';

/** Fill and outline for one day: its phase mark, plus the dashed overlay when a period was expected. */
function lookOf(mark: DayMark | undefined, expected: Expected | undefined): string {
  const fill = expected === 'pending' ? FILL.predicted : mark ? FILL[mark.kind] : '';
  const border = expected || mark?.kind === 'predicted' ? DASHED : mark?.kind === 'ovulation' ? SOLID_BRAND : '';
  return `${fill} ${border}`.trim();
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The small shape that carries each state, so colour is never the only signal. */
function MarkIcon({ kind, spotting, expected }: { kind: DayMark['kind'] | undefined; spotting: boolean; expected?: boolean }) {
  if (kind === 'period') return <Droplet aria-hidden data-icon="period" size={10} className="fill-current" />;
  if (expected) return <Droplet aria-hidden data-icon="expected" size={10} className="text-[var(--color-accent-ink)]" />;
  if (kind === 'predicted' || spotting) {
    return <Droplet aria-hidden data-icon={kind === 'predicted' ? 'predicted' : 'spotting'} size={10}
                    className="text-[var(--color-accent-ink)]" />;
  }
  if (kind === 'ovulation') return <Egg aria-hidden data-icon="ovulation" size={10} className="text-[var(--color-brand)]" />;
  if (kind === 'fertile') return <span aria-hidden data-icon="fertile" className="h-1.5 w-1.5 rounded-full bg-[var(--color-brand)]" />;
  return null;
}

function cellLabel(
  key: string, mark: DayMark | undefined, expected: Expected | undefined, day: CycleDay | undefined, future: boolean,
): string {
  const parts: string[] = [];
  if (day?.flow === 'spotting') parts.push('spotting');
  else if (day?.flow) parts.push(`period, ${FLOW_LABELS[day.flow].toLowerCase()} flow`);
  else if (mark) parts.push(MARK_TEXT[mark.kind]);
  if (mark && day?.flow === 'spotting') parts.push(MARK_TEXT[mark.kind]);
  if (expected) parts.push(EXPECTED_TEXT[expected]);
  if (day?.mood) parts.push(`mood ${moodLabel(day.mood).toLowerCase()}`);
  if (day?.tags?.length) parts.push(day.tags.map((t) => FEELING_LABELS[t as Feeling]?.toLowerCase() ?? t).join(', '));
  if (!parts.length) parts.push(future ? 'upcoming' : 'nothing logged');
  return `${labelDate(key)}: ${parts.join('; ')}`;
}

interface QuickAction { label: string; flow: Exclude<Flow, 'spotting'> }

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
      <TodayCard analysis={analysis} ready={patterns.ready} today={today} quick={quick} busy={busy} error={error}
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
        <Legend />
      </section>

      <Patterns patterns={patterns} />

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

function TodayCard({ analysis, ready, today, quick, busy, error, onQuick, onLog, onStart }: {
  analysis: ReturnType<typeof analyzeCycle>; ready: boolean; today: string;
  quick: QuickAction | null; busy: boolean; error: string | null; onQuick: () => void; onLog: () => void;
  onStart: () => void;
}) {
  const card = 'rounded-[20px] border border-[var(--color-line)] bg-[var(--color-panel)] p-5 shadow-[0_4px_16px_rgba(46,34,74,.08)]';
  const primary = (label: string, onClick: () => void) => (
    <button type="button" onClick={onClick} disabled={busy} aria-busy={busy || undefined} className="btn-primary px-5">{label}</button>
  );
  const problem = error && <p role="alert" className="mt-3 text-sm text-[var(--color-danger)]">{error}</p>;

  if (!analysis.lastStart || !analysis.nextStart || !analysis.today) {
    return (
      <section aria-labelledby="cycle-today" className={card}>
        <h2 id="cycle-today" className="text-base font-extrabold">Start your cycle log</h2>
        <p className="mt-1 text-sm text-[var(--color-subtle)]">
          Log the first day of your last period to see predictions. Tap any past day in the calendar to log it.
        </p>
        <div className="mt-4">{primary('Log period', onStart)}</div>
      </section>
    );
  }
  if (analysis.stale) {
    return (
      <section aria-labelledby="cycle-today" className={card}>
        <h2 id="cycle-today" className="text-base font-extrabold">Catch up your cycle log</h2>
        <p className="mt-1 text-sm text-[var(--color-subtle)]">
          {`Your last logged period was ${daysBetween(analysis.lastStart, today)} days ago, so predictions are paused. Log your latest period to start again. Tap any past day in the calendar to log it.`}
        </p>
        <div className="mt-4">{primary('Log period', onStart)}</div>
      </section>
    );
  }
  const { cycleDay, phase } = analysis.today;
  const untilNext = daysBetween(today, analysis.nextStart);
  const next = analysis.lateBy > 0
    ? `Your period is ${plural(analysis.lateBy, 'day')} later than your usual ${analysis.usualCycle}-day cycle.`
    : untilNext === 0
      ? 'Your period may start today.'
      : `Next period in about ${plural(untilNext, 'day')} (${formatShort(analysis.nextStart)}).`;
  const note = analysis.lateBy > 0
    ? 'Cycles shift with stress, sleep, travel and illness. Log it when it starts.'
    : phase ? PHASE_NOTES[phase] : null;
  const shift = analysis.lastShift && analysis.lastShift.actual === analysis.lastStart ? analysis.lastShift : null;
  return (
    <section aria-labelledby="cycle-today" className={card}>
      <h2 id="cycle-today" className="text-base font-extrabold">{`Day ${cycleDay} of your cycle`}</h2>
      {phase && analysis.lateBy === 0 && (
        <p className="mt-1 text-sm font-semibold text-[var(--color-accent-ink)]">{PHASE_LABELS[phase]}</p>
      )}
      <p className="mt-2 text-sm">{next}</p>
      {analysis.cycleSamples === 0 ? (
        <p className="mt-1 text-sm text-[var(--color-subtle)]">Based on a typical 28-day cycle until you log your next period.</p>
      ) : (
        <p className="mt-1 text-sm text-[var(--color-subtle)]">
          {`Based on your last ${plural(analysis.cycleSamples, 'cycle')} (about ${analysis.usualCycle} days).`}
        </p>
      )}
      {shift && (
        <p className="mt-1 text-sm text-[var(--color-subtle)]">
          {shift.days === 0
            ? 'Your last period came right on time.'
            : `Your last period came ${plural(Math.abs(shift.days), 'day')} ${shift.days > 0 ? 'later' : 'earlier'} than predicted.`}
        </p>
      )}
      {analysis.irregular && (
        <p className="mt-1 text-sm text-[var(--color-subtle)]">Your cycles vary by more than a week, so predictions are rough.</p>
      )}
      {note && <p className="mt-3 rounded-2xl bg-[var(--color-blush)] p-3 text-sm">{note}</p>}
      {!ready && note && (
        <p className="mt-2 text-xs text-[var(--color-subtle)]">Everyone is different. Your own patterns appear after a few cycles.</p>
      )}
      {problem}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {quick ? primary(quick.label, onQuick) : primary('Log today', onLog)}
        <button type="button" onClick={onStart} className="btn-glass px-4 py-2.5 text-sm font-semibold">Start of period</button>
        {quick && (
          <button type="button" onClick={onLog} className="btn-glass px-4 py-2.5 text-sm font-semibold">Add details</button>
        )}
      </div>
    </section>
  );
}

function Legend() {
  const swatch = 'grid h-5 w-5 place-items-center rounded-full';
  const items: { label: string; className: string; kind?: DayMark['kind']; expected?: boolean; logged?: boolean }[] = [
    { label: 'Period', className: lookOf({ kind: 'period', phase: 'period' }, undefined), kind: 'period' },
    { label: 'Predicted period', className: lookOf({ kind: 'predicted', phase: 'period' }, undefined), kind: 'predicted' },
    { label: 'Expected, came on another day', className: lookOf(undefined, 'passed'), expected: true },
    { label: 'Fertile (estimate)', className: lookOf({ kind: 'fertile', phase: 'fertile' }, undefined), kind: 'fertile' },
    { label: 'Ovulation (estimate)', className: lookOf({ kind: 'ovulation', phase: 'fertile' }, undefined), kind: 'ovulation' },
    { label: 'Lower fertility (estimate)', className: lookOf({ kind: 'lower', phase: 'luteal' }, undefined), kind: 'lower' },
    { label: 'Mood or feelings logged', className: 'relative border border-[var(--color-line)]', logged: true },
  ];
  return (
    <div data-testid="cycle-legend" className="mt-3">
      <ul className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-[var(--color-subtle)]">
        {items.map((item) => (
          <li key={item.label} className="flex items-center gap-1.5">
            <span aria-hidden className={`${swatch} ${item.className}`}>
              {(item.kind || item.expected) && <MarkIcon kind={item.kind} spotting={false} expected={item.expected} />}
              {item.logged && <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-fg)]" />}
            </span>
            {item.label}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-[var(--color-subtle)]">
        Fertile and lower-fertility days are estimates from your past cycles. They are not birth control.
      </p>
    </div>
  );
}

function Patterns({ patterns }: { patterns: ReturnType<typeof cyclePatterns> }) {
  return (
    <section aria-labelledby="cycle-patterns"
             className="mt-4 rounded-[20px] border border-[var(--color-line)] bg-[var(--color-panel)] p-5 shadow-[0_4px_16px_rgba(46,34,74,.08)]">
      <h2 id="cycle-patterns" className="text-base font-extrabold">Your patterns</h2>
      {!patterns.ready ? (
        <p className="mt-1 text-sm text-[var(--color-subtle)]">
          {`Patterns appear after ${PATTERN_CYCLES} full cycles with mood logs. So far: ${patterns.cyclesWithMood} of ${PATTERN_CYCLES}.`}
        </p>
      ) : patterns.phases.length === 0 ? (
        <p className="mt-1 text-sm text-[var(--color-subtle)]">Log a mood on a few more days in each phase to see patterns.</p>
      ) : (
        <>
          {patterns.lowest && (
            <p className="mt-2 rounded-2xl bg-[var(--color-blush)] p-3 text-sm">
              {`Your mood tends to dip ${DIP[patterns.lowest]}.`}
            </p>
          )}
          <ul className="mt-3 space-y-3">
            {patterns.phases.map((p) => (
              <li key={p.phase} className="text-sm">
                <p className="font-semibold">{PHASE_LABELS[p.phase]}</p>
                <p className="text-[var(--color-subtle)]">
                  {`Mostly ${moodLabel(p.mood).toLowerCase()} (${plural(p.count, 'day')} logged)`}
                  {p.tags.length > 0 && `. Often: ${p.tags.map((t) => FEELING_LABELS[t.tag as Feeling] ?? t.tag).join(', ')}`}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
