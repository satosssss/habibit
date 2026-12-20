'use client';
import { Droplet, Egg } from 'lucide-react';
import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import {
  analyzeCycle, cyclePatterns, daysBetween, FEELING_LABELS, FLOW_LABELS, moodLabel, PATTERN_CYCLES, PHASE_LABELS, PHASE_NOTES,
  type CycleDay, type DayMark, type Feeling, type Phase,
} from '@/lib/cycle';
import { listCycleDays } from '@/lib/cycleRepo';
import { classifyDate, formatShort, monthGrid, todayKey } from '@/lib/dates';
import { useLiveQuery } from '@/lib/useLiveQuery';
import { CycleDaySheet } from './CycleDaySheet';
import { labelDate, MonthNav, WeekdayHeader, type Cursor } from './MonthNav';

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

const CELL = 'relative flex h-11 w-11 flex-col items-center justify-center gap-0.5 rounded-xl text-sm';
const KIND_CLASS: Record<DayMark['kind'], string> = {
  period: 'bg-[var(--color-accent)] font-bold text-[var(--color-on-accent)]',
  predicted: 'border-2 border-dashed border-[var(--color-accent-ink)] bg-[var(--color-blush)]',
  fertile: 'bg-[var(--color-muted)]',
  ovulation: 'border-2 border-[var(--color-brand)] bg-[var(--color-muted)]',
  lower: 'bg-[var(--color-cream)]',
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The small shape that carries each state, so colour is never the only signal. */
function MarkIcon({ kind, spotting }: { kind: DayMark['kind'] | undefined; spotting: boolean }) {
  if (kind === 'period') return <Droplet aria-hidden data-icon="period" size={10} className="fill-current" />;
  if (kind === 'predicted' || spotting) {
    return <Droplet aria-hidden data-icon={kind === 'predicted' ? 'predicted' : 'spotting'} size={10}
                    className="text-[var(--color-accent-ink)]" />;
  }
  if (kind === 'ovulation') return <Egg aria-hidden data-icon="ovulation" size={10} className="text-[var(--color-brand)]" />;
  if (kind === 'fertile') return <span aria-hidden data-icon="fertile" className="h-1.5 w-1.5 rounded-full bg-[var(--color-brand)]" />;
  return null;
}

function cellLabel(key: string, mark: DayMark | undefined, day: CycleDay | undefined, future: boolean): string {
  const parts: string[] = [];
  if (day?.flow === 'spotting') parts.push('spotting');
  else if (day?.flow) parts.push(`period, ${FLOW_LABELS[day.flow].toLowerCase()} flow`);
  else if (mark) parts.push(MARK_TEXT[mark.kind]);
  if (mark && day?.flow === 'spotting') parts.push(MARK_TEXT[mark.kind]);
  if (day?.mood) parts.push(`mood ${moodLabel(day.mood).toLowerCase()}`);
  if (day?.tags?.length) parts.push(day.tags.map((t) => FEELING_LABELS[t as Feeling]?.toLowerCase() ?? t).join(', '));
  if (!parts.length) parts.push(future ? 'upcoming' : 'nothing logged');
  return `${labelDate(key)}: ${parts.join('; ')}`;
}

/**
 * Calendar's Cycle view (cycle tracker spec): today's cycle summary, a month
 * of period / fertile / lower-fertility shading, the day sheet, and patterns
 * from her own history. Only rendered when cycle tracking is switched on.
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
  const [sheetDate, setSheetDate] = useState<string | null>(null);

  if (!mounted || !analysis || !patterns) {
    return <div aria-hidden className="skeleton h-40 w-full rounded-[20px]" />;
  }

  return (
    <>
      <TodayCard analysis={analysis} ready={patterns.ready} today={today} onLog={() => setSheetDate(today)} />

      <section aria-label="Cycle calendar" className="mt-4">
        <MonthNav cursor={cursor} setCursor={setCursor} mounted={mounted} />
        <WeekdayHeader />
        <div className="grid grid-cols-7 justify-items-center gap-1">
          {grid.map((key, i) => {
            if (!key) return <span key={`blank-${i}`} aria-hidden className="h-11 w-11" />;
            const future = classifyDate(key, today) === 'future';
            const mark = analysis.marks.get(key);
            const day = byDate.get(key);
            const spotting = day?.flow === 'spotting';
            const logged = !!(day?.mood || day?.tags?.length);
            const label = cellLabel(key, mark, day, future);
            const content = (
              <>
                <span aria-hidden>{Number(key.slice(8))}</span>
                <MarkIcon kind={mark?.kind} spotting={spotting} />
                {logged && (
                  <span aria-hidden data-icon="logged"
                        className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-[var(--color-fg)]" />
                )}
              </>
            );
            const look = `${CELL} ${mark ? KIND_CLASS[mark.kind] : ''}`;
            if (future) {
              return (
                <span key={key} aria-disabled="true" aria-label={label} data-mark={mark?.kind ?? 'none'}
                      className={`${look} ${mark ? '' : 'text-[var(--color-subtle)]'}`}>
                  {content}
                </span>
              );
            }
            return (
              <button key={key} type="button" aria-label={label} data-mark={mark?.kind ?? 'none'}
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
    </>
  );
}

function TodayCard({ analysis, ready, today, onLog }: {
  analysis: ReturnType<typeof analyzeCycle>; ready: boolean; today: string; onLog: () => void;
}) {
  const card = 'rounded-[20px] border border-[var(--color-line)] bg-[var(--color-panel)] p-5 shadow-[0_4px_16px_rgba(46,34,74,.08)]';
  const cta = (label: string) => <button type="button" onClick={onLog} className="btn-primary mt-4 px-5">{label}</button>;
  if (!analysis.lastStart || !analysis.nextStart || !analysis.today) {
    return (
      <section aria-labelledby="cycle-today" className={card}>
        <h2 id="cycle-today" className="text-base font-extrabold">Start your cycle log</h2>
        <p className="mt-1 text-sm text-[var(--color-subtle)]">
          Log the first day of your last period to see predictions. Tap any past day in the calendar to log it.
        </p>
        {cta('Log period')}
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
  return (
    <section aria-labelledby="cycle-today" className={card}>
      <h2 id="cycle-today" className="text-base font-extrabold">{`Day ${cycleDay} of your cycle`}</h2>
      {phase && analysis.lateBy === 0 && (
        <p className="mt-1 text-sm font-semibold text-[var(--color-accent-ink)]">{PHASE_LABELS[phase]}</p>
      )}
      <p className="mt-2 text-sm">{next}</p>
      {analysis.cycleSamples === 0 && (
        <p className="mt-1 text-sm text-[var(--color-subtle)]">Based on a typical 28-day cycle until you log your next period.</p>
      )}
      {analysis.irregular && (
        <p className="mt-1 text-sm text-[var(--color-subtle)]">Your cycles vary by more than a week, so predictions are rough.</p>
      )}
      {note && <p className="mt-3 rounded-2xl bg-[var(--color-blush)] p-3 text-sm">{note}</p>}
      {!ready && note && (
        <p className="mt-2 text-xs text-[var(--color-subtle)]">Everyone is different. Your own patterns appear after a few cycles.</p>
      )}
      {cta('Log today')}
    </section>
  );
}

function Legend() {
  const swatch = 'grid h-5 w-5 place-items-center rounded-md';
  const items: { label: string; className: string; kind?: DayMark['kind']; logged?: boolean }[] = [
    { label: 'Period', className: KIND_CLASS.period, kind: 'period' },
    { label: 'Predicted period', className: KIND_CLASS.predicted, kind: 'predicted' },
    { label: 'Fertile (estimate)', className: KIND_CLASS.fertile, kind: 'fertile' },
    { label: 'Ovulation (estimate)', className: KIND_CLASS.ovulation, kind: 'ovulation' },
    { label: 'Lower fertility (estimate)', className: KIND_CLASS.lower, kind: 'lower' },
    { label: 'Mood or feelings logged', className: 'relative border border-[var(--color-line)]', logged: true },
  ];
  return (
    <div data-testid="cycle-legend" className="mt-3">
      <ul className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-[var(--color-subtle)]">
        {items.map((item) => (
          <li key={item.label} className="flex items-center gap-1.5">
            <span aria-hidden className={`${swatch} ${item.className}`}>
              {item.kind && <MarkIcon kind={item.kind} spotting={false} />}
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
