'use client';
import { Check } from 'lucide-react';
import { useEffect, useState } from 'react';
import { classifyDate, formatWeekday, stripDays } from '@/lib/dates';
import { dayProgress, progressDash } from '@/lib/dayProgress';

const PLACEHOLDERS = [0, 1, 2, 3, 4, 5, 6];
// One shape for the real cell and its first-paint placeholder, so hydration never moves anything.
const SQUARE = 'aspect-square min-h-11 w-full max-w-14 rounded-2xl';

export interface DayCount {
  completed: number;
  scheduled: number;
}

const finite = (n: number) => (Number.isFinite(n) ? n : 0);

/**
 * The week strip: each day is a rounded square holding the weekday and the date,
 * and its outline is the day's progress, completed / scheduled habits:
 *   nothing scheduled  neutral outline
 *   0%                 gray outline
 *   1% to 99%          a purple arc, drawn clockwise to the exact ratio
 *   100%               a full pink outline, a soft tint and a check
 * The selected day gets a separate outer ring with a gap, so it can never be
 * mistaken for a progress outline. `progress` maps date keys to counts.
 */
export function DateStrip({
  selected, today, onSelect, progress,
}: {
  selected: string;
  today: string;
  onSelect: (key: string) => void;
  progress?: Record<string, DayCount>;
}) {
  // Prerendered HTML must stay clock-independent: a static /today build would
  // otherwise freeze the build week into the DOM (labels out of sync with the
  // click handlers, aria-current on the wrong day), so dates only render once
  // the client has mounted.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const days = stripDays(today);

  if (!mounted) {
    // Same grid and the same square as the real strip, but no date text, keys or states.
    return (
      <div className="grid grid-cols-7 justify-items-center gap-1 px-4 py-3" role="group" aria-label="Choose a day">
        {PLACEHOLDERS.map((index) => <div key={index} aria-hidden className={SQUARE} />)}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-7 justify-items-center gap-1 px-4 py-3" role="group" aria-label="Choose a day">
      {days.map((key) => {
        const kind = classifyDate(key, today);
        const isSelected = key === selected;
        const future = kind === 'future';
        const counts = future ? undefined : progress?.[key];
        const { state, ratio } = counts ? dayProgress(counts.completed, counts.scheduled) : { state: 'none' as const, ratio: 0 };
        const shown = future ? 'future' : state;
        const due = Math.max(0, Math.floor(finite(counts?.scheduled ?? 0)));
        const done = Math.max(0, Math.min(Math.floor(finite(counts?.completed ?? 0)), due));
        const description = !counts ? undefined
          : state === 'none' ? 'No habits scheduled'
            : `${state === 'complete' ? due : done} of ${due} habit${due === 1 ? '' : 's'} done`;
        const descId = `day-${key}-progress`;
        const drawsArc = ratio > 0;
        const trackNeutral = shown === 'none' || shown === 'empty' || shown === 'future';
        return (
          <button
            key={key}
            type="button"
            disabled={future}
            aria-current={isSelected ? 'date' : undefined}
            aria-label={key}
            aria-describedby={description ? descId : undefined}
            data-progress-state={shown}
            onClick={() => !future && onSelect(key)}
            className={[
              'relative isolate grid place-content-center transition',
              SQUARE,
              shown === 'complete' ? 'bg-[var(--color-blush)]' : future ? 'bg-transparent' : 'bg-[var(--glass-bg)]',
              isSelected ? 'ring-2 ring-[var(--color-fg)] ring-offset-2 ring-offset-[var(--color-bg)]' : '',
              future ? 'opacity-50' : 'hover:brightness-95',
            ].join(' ')}
          >
            <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" fill="none"
                 className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
              <rect data-track x="3" y="3" width="94" height="94" rx="22" pathLength={100}
                    stroke={trackNeutral ? 'var(--color-edge-soft)' : 'var(--color-line)'}
                    strokeOpacity={shown === 'none' || shown === 'future' ? 0.5 : 0.85}
                    strokeWidth={4} />
              {drawsArc && (
                <rect data-arc x="3" y="3" width="94" height="94" rx="22" pathLength={100}
                      stroke={shown === 'complete' ? 'var(--color-accent)' : 'var(--color-brand)'}
                      strokeWidth={7} strokeLinecap="round" strokeDasharray={progressDash(ratio)}
                      style={{ transition: 'stroke-dasharray 300ms ease' }} />
              )}
            </svg>
            <span className="relative flex flex-col items-center gap-0.5 leading-none">
              <span className={`text-[10px] ${isSelected ? 'font-bold text-[var(--color-fg)]' : 'font-semibold text-[var(--color-subtle)]'}`}>
                {formatWeekday(key)}
              </span>
              <span className={`text-sm font-extrabold tabular-nums ${future ? 'text-[var(--color-subtle)]' : 'text-[var(--color-fg)]'}`}>
                {Number(key.slice(8, 10))}
              </span>
            </span>
            {shown === 'complete' && (
              <Check size={10} strokeWidth={3} aria-hidden
                     className="absolute right-1 top-1 text-[var(--color-accent-ink)]" />
            )}
            {description && <span id={descId} className="sr-only">{description}</span>}
          </button>
        );
      })}
    </div>
  );
}
