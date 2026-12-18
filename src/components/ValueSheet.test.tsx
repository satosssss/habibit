import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Habit } from '@/lib/types';
import { ValueSheet } from './ValueSheet';

const habit: Habit = {
  id: 'q1', name: 'Drink Water', icon: 'droplet', color: '#6366f1', category: 'Health',
  intention: 'Be Grateful', type: 'quantity', target: 8, unit: 'cups',
  frequency: [0, 1, 2, 3, 4, 5, 6], order: 0, createdAt: 0,
};

const open = (over: Partial<Habit> = {}, value = 0) => {
  const onSave = vi.fn();
  const onClose = vi.fn();
  render(<ValueSheet habit={{ ...habit, ...over }} value={value} open onSave={onSave} onClose={onClose} />);
  return { onSave, onClose };
};
const input = () => screen.getByLabelText(/amount/i);
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save' }));

describe('ValueSheet (spec R4)', () => {
  it('saves a valid in-range value and closes', () => {
    const { onSave, onClose } = open({}, 3);
    fireEvent.change(input(), { target: { value: '6' } });
    save();
    expect(onSave).toHaveBeenCalledWith(6);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('caps the input at the target and shows the maximum helper', () => {
    open();
    expect(input()).toHaveAttribute('max', '8');
    expect(screen.getByText('Maximum 8 cups.')).toBeInTheDocument();
  });

  it("rejects an empty value in place — the old Number('') === 0 wipe is gone (R4)", () => {
    const { onSave, onClose } = open({}, 3);
    fireEvent.change(input(), { target: { value: '' } });
    save();
    expect(onSave).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();          // stays open, progress intact
    expect(screen.getByRole('alert'))
      .toHaveTextContent('Enter a number from 0 to 8 cups.');
  });

  it('rejects a typed value above the target with the same error (no silent clamp)', () => {
    const { onSave, onClose } = open({}, 3);
    fireEvent.change(input(), { target: { value: '11' } });
    save();
    expect(onSave).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('alert'))
      .toHaveTextContent('Enter a number from 0 to 8 cups.');
  });

  it('rejects a non-finite value (number inputs carry exponent notation)', () => {
    const { onSave, onClose } = open({}, 3);
    fireEvent.change(input(), { target: { value: '1e999' } });   // Number() → Infinity
    save();
    expect(onSave).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('saves on Enter exactly once, never double-saving', () => {
    const { onSave, onClose } = open({}, 3);
    fireEvent.change(input(), { target: { value: '5' } });
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('clears the error as soon as the user types again', () => {
    open({}, 3);
    fireEvent.change(input(), { target: { value: '' } });
    save();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    fireEvent.change(input(), { target: { value: '4' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('omits the unit when the habit has none', () => {
    render(<ValueSheet habit={{ ...habit, unit: '' }} value={0} open
                      onSave={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByText('Maximum 8.')).toBeInTheDocument();
  });

  // Slice D final-review finding: the base commit had text-base (16px) here;
  // the glass-input swap dropped it, and anything under 16px makes iOS Safari
  // auto-zoom the viewport on focus (the sheet is a stated 375px target).
  it('keeps the amount input at 16px so iOS never auto-zooms on focus', () => {
    open();
    expect(input()).toHaveClass('text-base');
  });
  describe('big number, steppers and quick amounts (UI refresh)', () => {
    const more = () => screen.getByRole('button', { name: 'Increase by one' });
    const less = () => screen.getByRole('button', { name: 'Decrease by one' });
    it('shows the current number large, out of the target', () => {
      open({}, 3);
      const readout = screen.getByTestId('value-readout');
      expect(readout).toHaveTextContent('3');
      expect(readout).toHaveTextContent('/ 8 cups');
      expect(readout.className).toContain('text-4xl');
    });
    it('the readout follows what is typed', () => {
      open({}, 3);
      fireEvent.change(input(), { target: { value: '6' } });
      expect(screen.getByTestId('value-readout')).toHaveTextContent('6');
    });
    it('plus and minus change the draft by one without saving', () => {
      const { onSave } = open({}, 3);
      fireEvent.click(more());
      expect(input()).toHaveValue(4);
      fireEvent.click(less());
      fireEvent.click(less());
      expect(input()).toHaveValue(2);
      expect(onSave).not.toHaveBeenCalled();
    });
    it('stops at zero and at the target, and says so by disabling the button', () => {
      open({}, 0);
      expect(less()).toBeDisabled();
      fireEvent.change(input(), { target: { value: '8' } });
      expect(more()).toBeDisabled();
      expect(less()).toBeEnabled();
    });
    it('plus from an empty field starts at one; minus is disabled there because empty counts as zero', () => {
      open({}, 3);
      fireEvent.change(input(), { target: { value: '' } });
      expect(less()).toBeDisabled();
      fireEvent.click(less());
      expect(input()).toHaveValue(null);                      // untouched
      fireEvent.click(more());
      expect(input()).toHaveValue(1);
    });
    it('a stepper clears a shown error and lands on the nearest valid number below an out-of-range one', () => {
      open({}, 3);
      fireEvent.change(input(), { target: { value: '11' } });
      save();
      expect(screen.getByRole('alert')).toBeInTheDocument();
      fireEvent.click(less());
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(input()).toHaveValue(8);                         // 11 - 1 = 10, clamped to the target
    });
    it('a fractional draft steps from its whole part', () => {
      open({}, 0);
      fireEvent.change(input(), { target: { value: '2.7' } });
      fireEvent.click(more());
      expect(input()).toHaveValue(3);
    });
    it('quick amounts fill the draft, and only Save writes it', () => {
      const { onSave } = open({}, 3);
      fireEvent.click(screen.getByRole('button', { name: 'Full' }));
      expect(input()).toHaveValue(8);
      expect(onSave).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Half' }));
      expect(input()).toHaveValue(4);
      fireEvent.click(screen.getByRole('button', { name: 'None' }));
      expect(input()).toHaveValue(0);
      fireEvent.click(screen.getByRole('button', { name: 'Full' }));
      save();
      expect(onSave).toHaveBeenCalledWith(8);
    });
    it('marks the quick amount that matches the draft as pressed', () => {
      open({}, 8);
      expect(screen.getByRole('button', { name: 'Full' })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('button', { name: 'None' })).toHaveAttribute('aria-pressed', 'false');
    });
    it('hides Half when it would duplicate None or Full', () => {
      open({ target: 1, unit: 'time' }, 0);
      expect(screen.queryByRole('button', { name: 'Half' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Full' })).toBeInTheDocument();
    });
    it('keeps the input uniquely labelled "Amount" and every control a 44px target', () => {
      open({}, 3);
      expect(screen.getAllByLabelText(/amount/i)).toHaveLength(1);
      for (const button of [more(), less(), screen.getByRole('button', { name: 'Full' })]) {
        expect(/h-12 w-12|chip/.test(button.className)).toBe(true);
      }
    });
    it('the readout is decorative: the input is the accessible control', () => {
      open({}, 3);
      expect(screen.getByTestId('value-readout')).toHaveAttribute('aria-hidden', 'true');
    });
  });
});
