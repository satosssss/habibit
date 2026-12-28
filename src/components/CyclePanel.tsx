'use client';
import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { countCycleDays, deleteCycleLog } from '@/lib/cycleRepo';
import { setCycleEnabled, useCycleEnabled } from '@/lib/cycleSetting';
import { useLiveQuery } from '@/lib/useLiveQuery';

/** Settings: the opt-in switch for the cycle tracker, and deleting its log (cycle tracker spec). */
export function CyclePanel() {
  const on = useCycleEnabled();
  const count = useLiveQuery(() => countCycleDays(), []);
  const [confirm, setConfirm] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const remove = async () => {
    try {
      await deleteCycleLog();
      setMessage({ kind: 'ok', text: 'Cycle log deleted.' });
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Delete failed.' });
    } finally {
      setConfirm(false);   // never strand the dialog over a failed write
    }
  };

  return (
    <section className="mt-6 glass-card p-4 mb-4">
      <h2 className="mb-2 text-xs font-bold uppercase tracking-widest text-[var(--color-subtle)]">Cycle tracking</h2>
      <p className="mb-3 text-sm text-[var(--color-subtle)]">
        Log your period, mood and feelings in Calendar. Your log stays on this device: it is not synced, exported or sent to AI.
      </p>
      <button type="button" aria-pressed={on} onClick={() => { setCycleEnabled(!on); setMessage(null); }}
              className="chip px-4 text-sm">
        Show cycle tracking in Calendar
      </button>
      {on && <p className="mt-3 text-sm">Find it in Calendar, under Cycle.</p>}
      {!on && !!count && (
        <p className="mt-3 text-sm text-[var(--color-subtle)]">
          Your cycle log is still on this device. Delete it below if you want it gone.
        </p>
      )}
      {!!count && !confirm && (
        <button type="button" onClick={() => { setConfirm(true); setMessage(null); }}
                className="mt-3 flex items-center gap-2 btn-glass border border-red-300 px-4 py-2.5 text-sm font-semibold text-[var(--color-danger)]">
          <Trash2 size={15} aria-hidden /> Delete cycle log
        </button>
      )}
      {confirm && (
        <div className="mt-3 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm dark:border-red-900 dark:bg-red-950">
          <p className="mb-2 font-semibold">Delete your whole cycle log? This can&apos;t be undone.</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setConfirm(false)} className="btn-glass px-3 py-2.5 text-sm">Cancel</button>
            <button type="button" onClick={() => void remove()}
                    className="rounded-xl bg-red-600 px-3 py-2.5 font-semibold text-white">Yes, delete</button>
          </div>
        </div>
      )}
      {message && (
        <p role={message.kind === 'error' ? 'alert' : 'status'}
           className={`mt-3 text-sm ${message.kind === 'error' ? 'text-[var(--color-danger)]' : 'text-[var(--color-subtle)]'}`}>
          {message.text}
        </p>
      )}
    </section>
  );
}
