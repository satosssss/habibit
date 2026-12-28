'use client';
import type { DayMark } from '@/lib/cycle';
import { lookOf, MarkIcon } from './cycleCell';

/** The key under the cycle calendar, plus the "estimates, not birth control" note. */
export function CycleLegend() {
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
