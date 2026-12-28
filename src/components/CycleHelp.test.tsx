import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CycleHelp } from './CycleHelp';

function open(props: Partial<React.ComponentProps<typeof CycleHelp>> = {}) {
  const onClose = vi.fn();
  const onAddPeriods = vi.fn();
  const view = render(<CycleHelp open onClose={onClose} onAddPeriods={onAddPeriods} {...props} />);
  return { onClose, onAddPeriods, ...view };
}
const next = () => fireEvent.click(screen.getByRole('button', { name: 'Next' }));

describe('CycleHelp', () => {
  it('opens on step 1 with a progress line, Next and Skip, and no Back', () => {
    open();
    expect(screen.getByRole('dialog', { name: 'How the cycle tracker works' })).toBeInTheDocument();
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Your cycle, on your device' })).toBeInTheDocument();
    expect(screen.getByText(/stays on this device/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toHaveClass('btn-primary');
    expect(screen.getByRole('button', { name: 'Skip' })).not.toHaveClass('btn-primary');
  });

  it('step 2 teaches how to add her last periods', () => {
    open();
    next();
    expect(screen.getByText('Step 2 of 3')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Add your last periods' })).toBeInTheDocument();
    const body = screen.getByTestId('help-body').textContent ?? '';
    expect(body).toContain('Tap Start of period');
    expect(body).toContain('last 2 or 3 periods');
    expect(body).toContain('how many days');
    expect(body).toMatch(/2 periods give one cycle length, 3 give an average of two/);
    expect(body).toMatch(/any order/);
  });

  it('step 3 teaches the routine, the circles and that fertility days are estimates', () => {
    open();
    next(); next();
    expect(screen.getByText('Step 3 of 3')).toBeInTheDocument();
    const body = screen.getByTestId('help-body').textContent ?? '';
    expect(body).toContain('Period started today');
    expect(body).toContain('Log today');
    expect(body).toMatch(/dashed circle/i);
    expect(body).toMatch(/not birth control/);
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
  });

  it('goes back a step and keeps its place', () => {
    open();
    next();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument();
  });

  it('can be skipped from the first two steps', () => {
    for (let steps = 0; steps < 2; steps++) {
      const { onClose, unmount } = open();
      for (let i = 0; i < steps; i++) next();
      fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
      expect(onClose).toHaveBeenCalledTimes(1);
      unmount();
    }
  });

  it('the last step offers Add my periods first and Done beside it', () => {
    const { onClose, onAddPeriods } = open();
    next(); next();
    expect(screen.getByRole('button', { name: 'Add my periods' })).toHaveClass('btn-primary');
    expect(screen.queryByRole('button', { name: 'Skip' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onAddPeriods).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Add my periods' }));
    expect(onAddPeriods).toHaveBeenCalledTimes(1);
  });

  it('starts again from step 1 each time it opens', () => {
    const { rerender, onClose, onAddPeriods } = open();
    next(); next();
    rerender(<CycleHelp open={false} onClose={onClose} onAddPeriods={onAddPeriods} />);
    rerender(<CycleHelp open onClose={onClose} onAddPeriods={onAddPeriods} />);
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument();
  });

  it('closes with Escape and the close button', () => {
    const { onClose } = open();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('renders nothing while closed', () => {
    open({ open: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
