import { celebrateBadges } from './badgeUnlock';
import { celebrateWins } from './challengeWin';
import { showUndoToast } from './completionToast';
import { evaluateBadges, evaluateChallenges, putEntry, undoEntry } from './repo';
import { isCompleted } from './stats';
import type { Habit } from './types';
import { clampedValue } from './values';
import { reportWriteError } from './writeError';

/**
 * The one way a habit's value for a day gets written from the UI (Home and the
 * Weekly overview). It writes, then says what happened in the single toast slot
 * with an Undo, then lets challenges and badges react.
 *
 *  - `prior` is the stored value before this write; undefined means "no entry yet".
 *  - A completion keeps the A2 wording ("Nice work — X is done!").
 *  - A write that changes nothing shows nothing.
 *  - A failed write shows the error banner and no toast.
 *  - Undo restores the exact previous state, and refuses if the entry changed since.
 */
export async function writeHabitValue(
  habit: Habit, date: string, value: number, prior: number | undefined,
): Promise<void> {
  const before = prior ?? 0;
  const after = clampedValue(habit, value);          // what putEntry will actually store
  try {
    await putEntry(habit.id, date, value);           // putEntry owns the clamp (R1)
    if (prior === after) return;                     // nothing changed: nothing to celebrate or undo
    const undo = () => { void undoEntry(habit.id, date, after, prior).catch(reportWriteError); };
    const unit = habit.unit ? ` ${habit.unit}` : '';
    if (!isCompleted(habit, before) && isCompleted(habit, after)) {
      showUndoToast(`Nice work — ${habit.name} is done!`, undo, { celebrate: true });   // A2: only after a successful write
    } else if (habit.type === 'quantity' && after > 0 && !isCompleted(habit, after)) {
      showUndoToast(`${habit.name}: ${after}/${habit.target}${unit}`, undo);
    } else {
      showUndoToast(`${habit.name} marked not done`, undo);
    }
    void evaluateChallenges()
      .then(celebrateWins)
      .then(() => evaluateBadges())
      .then(celebrateBadges)
      .catch(reportWriteError);                      // wins + badges pop the moment they happen
  } catch (err) {
    reportWriteError(err);                           // failure → banner, never a toast
  }
}
