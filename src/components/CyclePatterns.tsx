'use client';
import { cyclePatterns, FEELING_LABELS, moodLabel, PATTERN_CYCLES, PHASE_LABELS, type Feeling, type Phase } from '@/lib/cycle';
import { plural } from '@/lib/plural';

const DIP: Record<Phase, string> = {
  period: 'during your period',
  follicular: 'in the days after your period',
  fertile: 'around ovulation',
  luteal: 'after ovulation',
  premenstrual: 'in the days before your period',
};

/** "Your patterns": her own mood by cycle phase, once 3 full cycles have mood logs. */
export function CyclePatterns({ patterns }: { patterns: ReturnType<typeof cyclePatterns> }) {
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
