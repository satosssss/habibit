import { showUndoToast } from './completionToast';
import { saveCycleDay, undoCycleDay, type CycleDayInput } from './cycleRepo';
import type { CycleDay } from './cycle';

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
