'use client';
import {
  analyzeCycle, PHASE_LABELS, PHASE_NOTES, type Flow,
} from '@/lib/cycle';
import { daysBetween, formatShort } from '@/lib/dates';
import { plural } from '@/lib/plural';

/** A one-tap period action offered on the Today card (see CycleView). */
export interface QuickAction { label: string; flow: Exclude<Flow, 'spotting'> }

/**
 * The Cycle view's summary card: cycle day, phase, next period, how the last period compared with its
 * forecast, and the one primary action. Has an empty state and a paused state (see the cycle tracker spec).
 */
export function CycleTodayCard({ analysis, ready, today, quick, busy, error, onQuick, onLog, onStart }: {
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
