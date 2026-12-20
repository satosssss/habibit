'use client';
import { useEffect, useState } from 'react';
import { FEELINGS, FEELING_LABELS, FLOWS, FLOW_LABELS, MOODS, type CycleDay, type Flow } from '@/lib/cycle';
import { saveCycleDay, undoCycleDay } from '@/lib/cycleRepo';
import { showUndoToast } from '@/lib/completionToast';
import { formatLong, formatShort } from '@/lib/dates';
import { Sheet } from './Sheet';

/**
 * One day of the cycle log: period flow, mood and feelings, saved together
 * with one Save (cycle tracker spec). Saving offers Undo, which restores the
 * exact previous day and never overwrites a newer change.
 */
export function CycleDaySheet({
  date, day, today, open, onClose,
}: { date: string; day: CycleDay | undefined; today: string; open: boolean; onClose: () => void }) {
  const [flow, setFlow] = useState<Flow | null>(null);
  const [mood, setMood] = useState<number | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Reset the draft each time the sheet opens, from whatever is stored now.
  useEffect(() => {
    if (!open) return;
    setFlow(day?.flow ?? null);
    setMood(day?.mood ?? null);
    setTags(day?.tags ?? []);
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- open transition only; a live update must not wipe the draft
  }, [open, date]);

  const toggleTag = (tag: string) =>
    setTags((current) => (current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag]));

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const { before, after } = await saveCycleDay({ date, flow, mood, tags }, today);
      onClose();
      showUndoToast(after ? `Saved ${formatShort(date)}.` : `Cleared ${formatShort(date)}.`,
        () => { void undoCycleDay(date, before, after); });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const group = 'mb-4 flex flex-wrap gap-2';
  const legend = 'mb-2 text-xs font-bold uppercase tracking-widest text-[var(--color-subtle)]';
  return (
    <Sheet open={open} onClose={onClose} title={formatLong(date)}>
      <form noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <p id="cycle-flow" className={legend}>Period</p>
        <div role="group" aria-labelledby="cycle-flow" className={group}>
          <button type="button" aria-pressed={flow === null} onClick={() => setFlow(null)} className="chip px-4 text-sm">
            None
          </button>
          {FLOWS.map((f) => (
            <button key={f} type="button" aria-pressed={flow === f} onClick={() => setFlow(f)} className="chip px-4 text-sm">
              {FLOW_LABELS[f]}
            </button>
          ))}
        </div>
        <p id="cycle-mood" className={legend}>Mood</p>
        <div role="group" aria-labelledby="cycle-mood" className={group}>
          {MOODS.map((m) => (
            <button key={m.value} type="button" aria-pressed={mood === m.value}
                    onClick={() => setMood(mood === m.value ? null : m.value)} className="chip px-4 text-sm">
              {m.label}
            </button>
          ))}
        </div>
        <p id="cycle-feelings" className={legend}>Feelings</p>
        <div role="group" aria-labelledby="cycle-feelings" className={group}>
          {FEELINGS.map((f) => (
            <button key={f} type="button" aria-pressed={tags.includes(f)} onClick={() => toggleTag(f)}
                    className="chip px-4 text-sm">
              {FEELING_LABELS[f]}
            </button>
          ))}
        </div>
        {error && <p role="alert" className="mb-3 text-sm text-[var(--color-danger)]">{error}</p>}
        <button type="submit" aria-busy={saving || undefined} className="btn-primary w-full">Save</button>
      </form>
    </Sheet>
  );
}
