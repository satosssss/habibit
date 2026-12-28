/**
 * How one day of the cycle calendar looks and reads: its fill and dashed outline, the shape that carries
 * the state (so colour is never the only signal), and its spoken label. Shared by the grid and the legend.
 */
import { Droplet, Egg } from 'lucide-react';
import { FEELING_LABELS, FLOW_LABELS, moodLabel, type CycleDay, type DayMark, type Expected, type Feeling } from '@/lib/cycle';
import { labelDate } from './MonthNav';

const MARK_TEXT: Record<DayMark['kind'], string> = {
  period: 'period',
  predicted: 'predicted period',
  fertile: 'fertile window, estimate',
  ovulation: 'ovulation, estimate',
  lower: 'lower-fertility estimate',
};
const EXPECTED_TEXT: Record<Expected, string> = {
  pending: 'period expected, not started yet',
  passed: 'period was expected here',
};

// Every cycle day is a 44px circle. A dashed outline always means "a period was predicted or expected here".
export const CELL = 'relative flex h-11 w-11 flex-col items-center justify-center gap-0.5 rounded-full text-sm';
export const FILL: Record<DayMark['kind'], string> = {
  period: 'bg-[var(--color-accent)] font-bold text-[var(--color-on-accent)]',
  predicted: 'bg-[var(--color-blush)]',
  fertile: 'bg-[var(--color-muted)]',
  ovulation: 'bg-[var(--color-muted)]',
  lower: 'bg-[var(--color-cream)]',
};
export const DASHED = 'border-2 border-dashed border-[var(--color-accent-ink)]';
export const SOLID_BRAND = 'border-2 border-[var(--color-brand)]';

/** Fill and outline for one day: its phase mark, plus the dashed overlay when a period was expected. */
export function lookOf(mark: DayMark | undefined, expected: Expected | undefined): string {
  const fill = expected === 'pending' ? FILL.predicted : mark ? FILL[mark.kind] : '';
  const border = expected || mark?.kind === 'predicted' ? DASHED : mark?.kind === 'ovulation' ? SOLID_BRAND : '';
  return `${fill} ${border}`.trim();
}

/** The small shape that carries each state, so colour is never the only signal. */
export function MarkIcon({ kind, spotting, expected }: { kind: DayMark['kind'] | undefined; spotting: boolean; expected?: boolean }) {
  if (kind === 'period') return <Droplet aria-hidden data-icon="period" size={10} className="fill-current" />;
  if (expected) return <Droplet aria-hidden data-icon="expected" size={10} className="text-[var(--color-accent-ink)]" />;
  if (kind === 'predicted' || spotting) {
    return <Droplet aria-hidden data-icon={kind === 'predicted' ? 'predicted' : 'spotting'} size={10}
                    className="text-[var(--color-accent-ink)]" />;
  }
  if (kind === 'ovulation') return <Egg aria-hidden data-icon="ovulation" size={10} className="text-[var(--color-brand)]" />;
  if (kind === 'fertile') return <span aria-hidden data-icon="fertile" className="h-1.5 w-1.5 rounded-full bg-[var(--color-brand)]" />;
  return null;
}

export function cellLabel(
  key: string, mark: DayMark | undefined, expected: Expected | undefined, day: CycleDay | undefined, future: boolean,
): string {
  const parts: string[] = [];
  if (day?.flow === 'spotting') parts.push('spotting');
  else if (day?.flow) parts.push(`period, ${FLOW_LABELS[day.flow].toLowerCase()} flow`);
  else if (mark) parts.push(MARK_TEXT[mark.kind]);
  if (mark && day?.flow === 'spotting') parts.push(MARK_TEXT[mark.kind]);
  if (expected) parts.push(EXPECTED_TEXT[expected]);
  if (day?.mood) parts.push(`mood ${moodLabel(day.mood).toLowerCase()}`);
  if (day?.tags?.length) parts.push(day.tags.map((t) => FEELING_LABELS[t as Feeling]?.toLowerCase() ?? t).join(', '));
  if (!parts.length) parts.push(future ? 'upcoming' : 'nothing logged');
  return `${labelDate(key)}: ${parts.join('; ')}`;
}
