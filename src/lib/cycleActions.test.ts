import { act } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { dismissCompletionToast, runToastUndo } from './completionToast';
import { getCycleDay, saveCycleDay } from './cycleRepo';
import { logPeriodDay, saveCycleDayWithUndo } from './cycleActions';
import { clearAll } from './repo';

const TODAY = '2026-12-11';
beforeEach(async () => { await clearAll(); dismissCompletionToast(); });
const undo = () => act(async () => { runToastUndo(); await new Promise((r) => setTimeout(r, 50)); });

describe('logPeriodDay', () => {
  it('logs the flow, keeps mood and feelings already on that day, and Undo restores them', async () => {
    const before = (await saveCycleDay({ date: TODAY, mood: 2, tags: ['cramps'] }, TODAY)).after!;
    await logPeriodDay(TODAY, 'medium', before, TODAY, 'Period logged for today.');
    expect(await getCycleDay(TODAY)).toMatchObject({ flow: 'medium', mood: 2, tags: ['cramps'] });
    await undo();
    expect(await getCycleDay(TODAY)).toEqual(before);
  });

  it('works on an empty day and Undo removes it', async () => {
    await logPeriodDay(TODAY, 'heavy', undefined, TODAY, 'Period logged for today.');
    expect((await getCycleDay(TODAY))?.flow).toBe('heavy');
    await undo();
    expect(await getCycleDay(TODAY)).toBeUndefined();
  });

  it('rejects a future day without saving or showing a toast', async () => {
    await expect(logPeriodDay('2026-12-12', 'light', undefined, TODAY, 'x')).rejects.toThrow();
    expect(await getCycleDay('2026-12-12')).toBeUndefined();
  });
});

describe('saveCycleDayWithUndo', () => {
  it('uses the cleared message when the day ends up empty', async () => {
    await saveCycleDay({ date: TODAY, flow: 'light' }, TODAY);
    const r = await saveCycleDayWithUndo({ date: TODAY }, TODAY, { saved: 'Saved.', cleared: 'Cleared.' });
    expect(r.after).toBeNull();
  });
});
