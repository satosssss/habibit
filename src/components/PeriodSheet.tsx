'use client';
import { Minus, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { closeTo, type Run } from '@/lib/cycle';
import { logPeriodRangeWithUndo } from '@/lib/cycleActions';
import { MAX_PERIOD_DAYS } from '@/lib/cycleRepo';
import { addDays, daysBetween, formatShort, isValidDateKey } from '@/lib/dates';
import { Sheet } from './Sheet';

type PeriodFlow = 'light' | 'medium' | 'heavy';
const FLOWS: { value: PeriodFlow; label: string }[] = [
  { value: 'light', label: 'Light' }, { value: 'medium', label: 'Medium' }, { value: 'heavy', label: 'Heavy' },
];

/**
 * "Log a period": one form for a period that is starting now, one that started
 * off the prediction, and the last 2 or 3 periods when she first sets up
 * (cycle tracker spec, 2026-12-13). Writes the whole range with one Undo.
 */
export function PeriodSheet({
  open, onClose, today, runs, usualPeriod,
}: { open: boolean; onClose: () => void; today: string; runs: Run[]; usualPeriod: number }) {
  const [start, setStart] = useState(today);
  const [daysInput, setDaysInput] = useState<number | null>(null);
  const [flow, setFlow] = useState<PeriodFlow>('medium');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStart(today); setDaysInput(null); setFlow('medium'); setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset on open only
  }, [open]);

  const valid = isValidDateKey(start) && start <= today;
  // Days never reach past today, and never past the longest period we accept.
  const room = valid ? Math.min(MAX_PERIOD_DAYS, daysBetween(start, today) + 1) : 1;
  const fallback = Math.min(usualPeriod, room);          // starting today leaves room for 1 day only
  const days = Math.max(1, Math.min(daysInput ?? fallback, room));
  const end = valid ? addDays(start, days - 1) : start;
  const near = valid ? closeTo(runs, start, days) : null;

  const save = async () => {
    if (saving) return;
    if (!valid) { setError('Pick a day that has already happened.'); return; }
    setSaving(true);
    try {
      await logPeriodRangeWithUndo({ start, days, flow }, today);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const legend = 'mb-2 text-xs font-bold uppercase tracking-widest text-[var(--color-subtle)]';
  const stepClass = 'btn-glass h-12 w-12 shrink-0 !p-0 disabled:opacity-40';
  return (
    <Sheet open={open} onClose={onClose} title="Log a period">
      <form noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <p id="period-start" className={legend}>When did it start?</p>
        <div role="group" aria-labelledby="period-start" className="mb-2 flex flex-wrap gap-2">
          <button type="button" aria-pressed={start === today} onClick={() => { setStart(today); setError(null); }}
                  className="chip px-4 text-sm">Today</button>
          <button type="button" aria-pressed={start === addDays(today, -1)}
                  onClick={() => { setStart(addDays(today, -1)); setError(null); }}
                  className="chip px-4 text-sm">Yesterday</button>
        </div>
        <label className="mb-4 block text-sm text-[var(--color-subtle)]">
          Another date
          <input type="date" value={start} max={today}
                 onChange={(e) => { setStart(e.target.value); setError(null); }}
                 aria-invalid={error ? true : undefined}
                 className="mt-1 glass-input text-base" />
        </label>

        <p id="period-days" className={legend}>How many days did it last?</p>
        <div role="group" aria-labelledby="period-days" className="mb-1 flex items-center justify-center gap-4">
          <button type="button" aria-label="Fewer days" disabled={days <= 1}
                  onClick={() => setDaysInput(days - 1)} className={stepClass}>
            <Minus size={20} aria-hidden />
          </button>
          <p className="min-w-16 text-center text-4xl font-extrabold tabular-nums">
            <span data-testid="period-days">{days}</span>
          </p>
          <button type="button" aria-label="More days" disabled={days >= room}
                  onClick={() => setDaysInput(days + 1)} className={stepClass}>
            <Plus size={20} aria-hidden />
          </button>
        </div>
        <p className="mb-4 text-center text-xs text-[var(--color-subtle)]">
          {`Up to ${room} ${room === 1 ? 'day' : 'days'}. Days that haven't happened yet can't be logged.`}
        </p>

        <p id="period-flow" className={legend}>Flow</p>
        <div role="group" aria-labelledby="period-flow" className="mb-4 flex flex-wrap gap-2">
          {FLOWS.map((f) => (
            <button key={f.value} type="button" aria-pressed={flow === f.value} onClick={() => setFlow(f.value)}
                    className="chip px-4 text-sm">{f.label}</button>
          ))}
        </div>

        <p data-testid="period-summary" aria-live="polite" className="mb-3 text-sm font-semibold">
          {valid ? `Logs ${formatShort(start)}${days > 1 ? ` to ${formatShort(end)}` : ''} (${days} ${days === 1 ? 'day' : 'days'}).` : 'Pick a start date.'}
        </p>
        {near && (
          <p role="status" className="mb-3 rounded-2xl bg-[var(--color-blush)] p-3 text-sm">
            {near.kind === 'joined'
              ? `This touches the period you logged starting ${formatShort(near.start)}, so they will be joined into one period.`
              : `This is only ${near.apart} days from the period that started ${formatShort(near.start)}, so Habibit will count them as the same cycle.`}
          </p>
        )}
        {error && <p role="alert" className="mb-3 text-sm text-[var(--color-danger)]">{error}</p>}
        <button type="submit" aria-busy={saving || undefined} className="btn-primary w-full">Save period</button>
      </form>
    </Sheet>
  );
}
