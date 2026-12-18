'use client';

import { Minus, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Habit } from '@/lib/types';
import { Sheet } from './Sheet';

export function ValueSheet({
  habit, value, open, onSave, onClose,
}: { habit: Habit; value: number; open: boolean; onSave: (v: number) => void; onClose: () => void }) {
  const [draft, setDraft] = useState(String(value));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { if (open) { setDraft(String(value)); setError(null); } }, [open, value]);

  // `Number('')` is 0 — the empty string is checked explicitly so an empty
  // field can never read as a legitimate zero (spec R4: no silent wipes).
  const unit = habit.unit ? ` ${habit.unit}` : '';
  const parsed = Number(draft.trim());
  const valid = draft.trim() !== '' && Number.isFinite(parsed)
    && parsed >= 0 && parsed <= habit.target;

  const save = () => {
    if (!valid) {
      setError(`Enter a number from 0 to ${habit.target}${unit}.`);
      return;                                        // stay open — never discard silently
    }
    onSave(Math.floor(parsed));
    onClose();
  };

  // Steppers work from the draft's whole part, so a half-typed or fractional
  // draft never produces NaN; an empty or unreadable draft counts as zero.
  const whole = draft.trim() !== '' && Number.isFinite(parsed) ? Math.floor(parsed) : 0;
  const nudge = (delta: number) => {
    setDraft(String(Math.min(habit.target, Math.max(0, whole + delta))));
    setError(null);
  };
  const quick = (v: number) => { setDraft(String(v)); setError(null); };
  const half = Math.floor(habit.target / 2);
  const amounts = [
    { label: 'None', v: 0 },
    ...(half > 0 && half < habit.target ? [{ label: 'Half', v: half }] : []),
    { label: 'Full', v: habit.target },
  ];
  const shown = draft.trim() !== '' && Number.isFinite(parsed) ? Math.floor(Math.min(Math.max(parsed, 0), habit.target)) : 0;
  const stepClass = 'btn-glass h-12 w-12 shrink-0 !p-0 disabled:opacity-40';
  return (
    <Sheet open={open} onClose={onClose} title={habit.name}>
      {/* noValidate: native range validation would block submit (and show a
          browser bubble we can't style or announce); our inline role="alert"
          validation below owns every rejection case (spec R4). */}
      <form noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
        <p data-testid="value-readout" aria-hidden="true"
           className="mb-3 text-center text-4xl font-extrabold tabular-nums">
          {shown}
          <span className="ml-1.5 text-lg font-semibold text-[var(--color-subtle)]">{`/ ${habit.target}${unit}`}</span>
        </p>
        <div className="mb-1 flex items-end gap-3">
          <button type="button" aria-label="Decrease by one" onClick={() => nudge(-1)}
                  disabled={whole <= 0} className={stepClass}>
            <Minus size={20} aria-hidden />
          </button>
          <label className="block min-w-0 flex-1 text-sm text-[var(--color-subtle)]">
            {habit.unit ? `Amount (${habit.unit})` : 'Amount'}
            <input
              type="number" inputMode="numeric" min={0} max={habit.target} value={draft}
              onChange={(e) => { setDraft(e.target.value); setError(null); }}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } }}
              aria-invalid={error ? true : undefined}
              className="mt-1 glass-input text-center text-base"
            />
          </label>
          <button type="button" aria-label="Increase by one" onClick={() => nudge(1)}
                  disabled={whole >= habit.target} className={stepClass}>
            <Plus size={20} aria-hidden />
          </button>
        </div>
        <p className="mb-3 text-center text-xs text-[var(--color-subtle)]">{`Maximum ${habit.target}${unit}.`}</p>
        <div className="mb-4 flex flex-wrap justify-center gap-2">
          {amounts.map(({ label, v }) => (
            <button key={label} type="button" aria-pressed={valid && parsed === v}
                    onClick={() => quick(v)} className="chip px-4 text-sm">
              {label}
            </button>
          ))}
        </div>
        {error && <p role="alert" className="mb-3 text-xs text-[var(--color-danger)]">{error}</p>}
        <button type="submit"
                className="btn-primary w-full">
          Save
        </button>
      </form>
    </Sheet>
  );
}
