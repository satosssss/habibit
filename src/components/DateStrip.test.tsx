import { fireEvent, render, screen, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DateStrip } from './DateStrip';

// Strip for TODAY = Wed 2026-09-23: Fri 18, Sat 19, Sun 20, Mon 21, Tue 22, Wed 23 (today), Thu 24 (future).
const TODAY = '2026-09-23';
const DAYS = ['2026-09-18', '2026-09-19', '2026-09-20', '2026-09-21', '2026-09-22', '2026-09-23', '2026-09-24'];
const cell = (key: string) => screen.getByRole('button', { name: key });
const arc = (key: string) => cell(key).querySelector('[data-arc]');
const state = (key: string) => cell(key).getAttribute('data-progress-state');
const show = (props: Partial<React.ComponentProps<typeof DateStrip>> = {}) =>
  render(<DateStrip selected={TODAY} today={TODAY} onSelect={vi.fn()} {...props} />);

describe('DateStrip: structure and behaviour', () => {
  it('renders exactly 7 columns: 5 previous days, today, 1 future preview', () => {
    show();
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(7);
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(DAYS);
    expect(buttons[5]).toHaveAttribute('aria-current', 'date');
  });

  it('disables only the future preview', () => {
    show();
    const buttons = screen.getAllByRole('button');
    buttons.slice(0, 6).forEach((b) => expect(b).toBeEnabled());
    expect(buttons[6]).toBeDisabled();
  });

  it('reports taps on enabled days only', () => {
    const onSelect = vi.fn();
    show({ onSelect });
    fireEvent.click(cell('2026-09-20'));
    expect(onSelect).toHaveBeenCalledWith('2026-09-20');
    fireEvent.click(cell('2026-09-24'));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('marks the selected day independently of today', () => {
    show({ selected: '2026-09-20' });
    expect(cell('2026-09-20')).toHaveAttribute('aria-current', 'date');
    expect(cell('2026-09-23')).not.toHaveAttribute('aria-current');
  });

  it('puts the weekday and the date number inside each square', () => {
    show();
    expect(within(cell('2026-09-20')).getByText('Sun')).toBeInTheDocument();
    expect(within(cell('2026-09-20')).getByText('20')).toBeInTheDocument();
    expect(within(cell('2026-09-18')).getByText('Fri')).toBeInTheDocument();
  });

  it('is a uniform rounded square with a 44px minimum, and the old connector lines are gone', () => {
    const { container } = show();
    for (const key of DAYS) {
      expect(cell(key).className).toContain('aspect-square');
      expect(cell(key).className).toContain('min-h-11');
      expect(cell(key).className).toContain('rounded-2xl');
    }
    expect(container.querySelectorAll('span.h-0\\.5')).toHaveLength(0);
  });

  it('keeps the button name as the date key and adds the progress as a description', () => {
    show({ progress: { '2026-09-22': { completed: 3, scheduled: 4 } } });
    const button = cell('2026-09-22');
    expect(button).toHaveAccessibleDescription('3 of 4 habits done');
  });
});

describe('DateStrip: the progress outline', () => {
  const progress = {
    '2026-09-18': { completed: 0, scheduled: 4 },   // 0%
    '2026-09-19': { completed: 1, scheduled: 4 },   // 25%
    '2026-09-20': { completed: 4, scheduled: 4 },   // 100%
    '2026-09-21': { completed: 0, scheduled: 0 },   // nothing scheduled
    '2026-09-22': { completed: 2, scheduled: 3 },   // 66.67%
    '2026-09-23': { completed: 1, scheduled: 2 },   // today, half done
    '2026-09-24': { completed: 0, scheduled: 5 },   // the future
  };

  it('classifies every day', () => {
    show({ progress });
    expect(DAYS.map(state)).toEqual(['empty', 'partial', 'complete', 'none', 'partial', 'partial', 'future']);
  });

  it('0%: a neutral gray outline and no progress arc', () => {
    show({ progress });
    expect(arc('2026-09-18')).toBeNull();
    const track = cell('2026-09-18').querySelector('[data-track]')!;
    expect(track.getAttribute('stroke')).toBe('var(--color-edge-soft)');
  });

  it('1% to 99%: an arc in the brand purple, drawn to exactly the completion ratio', () => {
    show({ progress });
    expect(arc('2026-09-19')!.getAttribute('stroke-dasharray')).toBe('25 75');
    expect(arc('2026-09-22')!.getAttribute('stroke-dasharray')).toBe('66.67 33.33');
    expect(arc('2026-09-23')!.getAttribute('stroke-dasharray')).toBe('50 50');
    expect(arc('2026-09-19')!.getAttribute('stroke')).toBe('var(--color-brand)');
    expect(arc('2026-09-19')!.getAttribute('pathLength')).toBe('100');
  });

  it('100%: a full pink outline with a soft tint and a check, not just a colour change', () => {
    show({ progress });
    expect(arc('2026-09-20')!.getAttribute('stroke-dasharray')).toBe('100 0');
    expect(arc('2026-09-20')!.getAttribute('stroke')).toBe('var(--color-accent)');
    expect(cell('2026-09-20').className).toContain('bg-[var(--color-blush)]');
    expect(cell('2026-09-20').querySelector('svg.lucide-check')).toBeInTheDocument();
    expect(cell('2026-09-19').querySelector('svg.lucide-check')).toBeNull();
  });

  it('a day with nothing scheduled keeps a neutral outline, with no arc and no division by zero', () => {
    const { container } = show({ progress });
    expect(arc('2026-09-21')).toBeNull();
    expect(cell('2026-09-21')).toHaveAccessibleDescription('No habits scheduled');
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
  });

  it('never draws progress on a future day, even if some is passed in', () => {
    show({ progress });
    expect(arc('2026-09-24')).toBeNull();
    expect(cell('2026-09-24')).not.toHaveAccessibleDescription(/habits done/);
    expect(cell('2026-09-24').className).toContain('opacity-50');
  });

  it('without any progress data every day is neutral (the strip still works)', () => {
    show();
    expect(DAYS.map(state)).toEqual(['none', 'none', 'none', 'none', 'none', 'none', 'future']);
    expect(document.querySelectorAll('[data-arc]')).toHaveLength(0);
  });

  it('survives hostile numbers without producing NaN in the markup', () => {
    const { container } = show({
      progress: {
        '2026-09-19': { completed: Number.NaN, scheduled: 4 },
        '2026-09-20': { completed: -2, scheduled: 4 },
        '2026-09-21': { completed: 9, scheduled: 4 },
        '2026-09-22': { completed: 1, scheduled: Number.POSITIVE_INFINITY },
      },
    });
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
    expect(state('2026-09-21')).toBe('complete');
    expect(arc('2026-09-21')!.getAttribute('stroke-dasharray')).toBe('100 0');
  });

  it('describes a single habit in the singular', () => {
    show({ progress: { '2026-09-22': { completed: 1, scheduled: 1 } } });
    expect(cell('2026-09-22')).toHaveAccessibleDescription('1 of 1 habit done');
  });
});

describe('DateStrip: the selected day stays distinct from the outline', () => {
  const progress = {
    '2026-09-20': { completed: 4, scheduled: 4 },
    '2026-09-22': { completed: 1, scheduled: 4 },
  };

  it('selection is an outer ring with a gap, separate from the outline inside', () => {
    show({ selected: '2026-09-22', progress });
    const selected = cell('2026-09-22');
    expect(selected.className).toContain('ring-2');
    expect(selected.className).toContain('ring-offset-2');
    expect(selected.className).toContain('ring-[var(--color-fg)]');
    expect(selected.querySelector('[data-arc]')).not.toBeNull();       // the completion outline is still there
    expect(cell('2026-09-20').className).not.toContain('ring-2');
  });

  it('a selected complete day keeps both: the full pink outline and the ring', () => {
    show({ selected: '2026-09-20', progress });
    expect(cell('2026-09-20').className).toContain('ring-2');
    expect(arc('2026-09-20')!.getAttribute('stroke-dasharray')).toBe('100 0');
    expect(state('2026-09-20')).toBe('complete');
  });

  it('the selected day is bold in the label, others are quiet', () => {
    show({ selected: '2026-09-22', progress });
    expect(within(cell('2026-09-22')).getByText('Tue').className).toContain('font-bold');
    expect(within(cell('2026-09-20')).getByText('Sun').className).not.toContain('font-bold');
  });
});

describe('DateStrip: first paint', () => {
  it('prerenders clock-independent placeholders, then the 7 day buttons after mount', () => {
    const html = renderToString(<DateStrip selected={TODAY} today={TODAY} onSelect={vi.fn()} />);
    expect(html).toContain('aria-label="Choose a day"');
    expect(html).not.toContain('aria-label="2026-');             // no day keys
    expect(html).not.toMatch(/>(Mon|Tue|Wed|Thu|Fri|Sat|Sun)</);   // no weekday labels
    expect(html).not.toMatch(/>[1-9]\d?</);                      // no day numerals
    expect(html).not.toContain('<svg');                          // no outlines before the clock is known
    show();
    expect(screen.getAllByRole('button')).toHaveLength(7);
  });

  it('reserves exactly the same square as the real cell, so nothing shifts on hydration', () => {
    const container = document.createElement('div');
    container.innerHTML = renderToString(<DateStrip selected={TODAY} today={TODAY} onSelect={vi.fn()} />);
    const placeholders = container.querySelectorAll('[aria-hidden="true"]');
    expect(placeholders).toHaveLength(7);
    show();
    const real = cell('2026-09-20').className.split(/\s+/);
    for (const placeholder of placeholders) {
      for (const cls of ['aspect-square', 'min-h-11', 'w-full', 'max-w-14', 'rounded-2xl']) {
        expect(placeholder.className.split(/\s+/)).toContain(cls);
        expect(real).toContain(cls);
      }
    }
  });
});
