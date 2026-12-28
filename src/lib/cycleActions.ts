import { showUndoToast } from './completionToast';
import {
  saveCycleDay, savePeriodRange, undoCycleDay, undoPeriodRange,
  type CycleDayInput, type DayChange, type PeriodRangeInput,
} from './cycleRepo';
import type { CycleDay } from './cycle';
import { addDays, formatShort } from './dates';

/**
 * Saves one cycle day and offers Undo (one write path for the day sheet and
 * the quick buttons). Throws, without a toast, when the day is rejected.
 */
export async function saveCycleDayWithUndo(
  input: CycleDayInput, today: string, messages: { saved: string; cleared: string },
): Promise<{ before: CycleDay | null; after: CycleDay | null }> {
  const result = await saveCycleDay(input, today);
  const { before, after } = result;
  showUndoToast(after ? messages.saved : messages.cleared, () => { void undoCycleDay(input.date, before, after); });
  return result;
}

/**
 * Logs a period day without opening the sheet. Keeps any mood and feelings
 * already logged for that day, and replaces only the flow.
 */
export function logPeriodDay(
  date: string, flow: 'light' | 'medium' | 'heavy', existing: CycleDay | undefined, today: string, message: string,
) {
  return saveCycleDayWithUndo(
    { date, flow, mood: existing?.mood ?? null, tags: existing?.tags ?? null },
    today, { saved: message, cleared: message },
  );
}

/** "Period logged for Dec 7." or "Period logged, Dec 7 to Dec 11." */
export function periodRangeMessage(start: string, days: number): string {
  return days === 1
    ? `Period logged for ${formatShort(start)}.`
    : `Period logged, ${formatShort(start)} to ${formatShort(addDays(start, days - 1))}.`;
}

/** Logs a whole period in one write and offers one Undo for the whole range. */
export async function logPeriodRangeWithUndo(input: PeriodRangeInput, today: string): Promise<DayChange[]> {
  const changes = await savePeriodRange(input, today);
  showUndoToast(periodRangeMessage(input.start, input.days), () => { void undoPeriodRange(changes); });
  return changes;
}
