'use client';
import { useEffect, useState } from 'react';
import { Sheet } from './Sheet';

const STEPS = [
  {
    title: 'Your cycle, on your device',
    body: (
      <>
        <p>Log your period, your mood and how you feel. Habibit learns your usual cycle from what you log and tells you when your next period is likely, and which part of your cycle you are in.</p>
        <p>Your cycle log stays on this device. It is never synced, exported or sent to AI.</p>
      </>
    ),
  },
  {
    title: 'Add your last periods',
    body: (
      <>
        <p>Tap Start of period. Pick the day it started and how many days it lasted, then save. Do this for your last 2 or 3 periods, in any order.</p>
        <p>2 periods give one cycle length, 3 give an average of two. The more you add, the better the prediction. Until then Habibit assumes a typical 28-day cycle.</p>
        <p>Not sure of an exact date? A close guess is fine. You can tap any past day in the calendar to fix it later.</p>
      </>
    ),
  },
  {
    title: 'Every month after that',
    body: (
      <>
        <p>When your period starts, tap Period started today. If it started on another day, tap Start of period. On the next days tap Period continues today. Use Log today to add your mood and feelings.</p>
        <p>A dashed circle on the calendar shows where a period is expected. If it comes on a different day, the solid pink days show when it really came, and the next prediction adjusts.</p>
        <p>Fertile and lower-fertility days are estimates from your past cycles. They are not birth control.</p>
      </>
    ),
  },
] as const;

/**
 * The first-time tutorial and the Help pop-up for the Cycle view (cycle
 * tracker spec, 2026-12-13): three short steps with Back, Next and Skip.
 */
export function CycleHelp({
  open, onClose, onAddPeriods,
}: { open: boolean; onClose: () => void; onAddPeriods: () => void }) {
  const [step, setStep] = useState(0);
  useEffect(() => { if (open) setStep(0); }, [open]);
  const current = STEPS[step];
  const last = step === STEPS.length - 1;
  return (
    <Sheet open={open} onClose={onClose} title="How the cycle tracker works">
      <p className="mb-1 text-xs font-bold uppercase tracking-widest text-[var(--color-subtle)]">{`Step ${step + 1} of ${STEPS.length}`}</p>
      <h3 className="mb-2 text-base font-extrabold">{current.title}</h3>
      <div data-testid="help-body" className="mb-5 space-y-3 text-sm">{current.body}</div>
      <div className="flex flex-wrap items-center gap-3">
        {last ? (
          <>
            <button type="button" onClick={onAddPeriods} className="btn-primary px-5">Add my periods</button>
            <button type="button" onClick={onClose} className="btn-glass px-4 py-2.5 text-sm font-semibold">Done</button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => setStep(step + 1)} className="btn-primary px-5">Next</button>
            <button type="button" onClick={onClose} className="btn-glass px-4 py-2.5 text-sm font-semibold">Skip</button>
          </>
        )}
        {step > 0 && (
          <button type="button" onClick={() => setStep(step - 1)}
                  className="min-h-11 rounded-full px-3 text-sm font-semibold text-[var(--color-accent-ink)]">Back</button>
        )}
      </div>
    </Sheet>
  );
}
