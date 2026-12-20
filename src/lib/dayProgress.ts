/**
 * How much of a day's scheduled habits are done, for the date strip's outline.
 *   none      nothing was scheduled that day (neutral outline, no progress)
 *   empty     something was scheduled and nothing is done yet (0%)
 *   partial   1% to 99%
 *   complete  everything scheduled is done
 * Off-schedule ("bonus") completions are not part of the ratio, exactly like the
 * week rate and the Home summary, so the strip can never disagree with them.
 */
export type DayProgressState = 'none' | 'empty' | 'partial' | 'complete';

export interface DayProgress {
  state: DayProgressState;
  /** 0 to 1, always finite. */
  ratio: number;
}

const finite = (value: number): number => (Number.isFinite(value) ? value : 0);

export function dayProgress(completed: number, scheduled: number): DayProgress {
  const due = Math.max(0, finite(scheduled));
  if (due === 0) return { state: 'none', ratio: 0 };
  const done = Math.min(Math.max(0, Number.isFinite(completed) ? completed : completed === Infinity ? due : 0), due);
  if (done === 0) return { state: 'empty', ratio: 0 };
  if (done >= due) return { state: 'complete', ratio: 1 };
  return { state: 'partial', ratio: done / due };
}

/**
 * `stroke-dasharray` for an SVG shape whose `pathLength` is 100: the drawn
 * length, then the gap. A ratio of 1 draws the whole outline.
 */
export function progressDash(ratio: number): string {
  const drawn = Math.round(Math.min(1, Math.max(0, finite(ratio))) * 10000) / 100;
  return `${drawn} ${Math.round((100 - drawn) * 100) / 100}`;
}
