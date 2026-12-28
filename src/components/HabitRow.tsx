'use client';
import { Check, Play } from 'lucide-react';
import { nameIcon } from '@/lib/icons';
import { subtext } from '@/lib/labels';
import type { Habit } from '@/lib/types';
import { clampedValue } from '@/lib/values';
import { FlameBadge } from './FlameBadge';
import { ProgressRing } from './ProgressRing';

export interface HabitRowProps {
  habit: Habit;
  value: number;
  streak: number;
  onToggle: () => void;
  onStep: (delta: number) => void;
  onOpenTimer: () => void;
  onOpenValue: () => void;
}

const RING = 48;
const ICON = 36;

/** The check circle: quiet when open, accent-filled when done. A 44px target. */
function CheckButton({ habit, done, onToggle }: { habit: Habit; done: boolean; onToggle: () => void }) {
  return (
    <button type="button"
            aria-label={done ? `Mark ${habit.name} not done` : `Mark ${habit.name} done`}
            onClick={onToggle}
            className={done
              ? 'grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 border-[var(--color-shadow-ink)] bg-[var(--color-accent)] text-[var(--color-on-accent)] shadow-[0_2px_0_var(--color-shadow-ink)]'
              : 'grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 border-[var(--color-edge-soft)] bg-[var(--glass-bg)] text-[var(--color-subtle)]'}>
      {done ? <Check size={22} strokeWidth={3} aria-hidden /> : <Check size={20} strokeWidth={2.5} className="opacity-40" aria-hidden />}
    </button>
  );
}

/**
 * UI refresh: one primary action per row.
 *   yes/no    a check
 *   quantity  one "+1" (a wrong tap is fixed with the Undo pill; exact counts
 *             through the count area, which opens the exact-value sheet)
 *   timer     Play, plus a quiet check so a timer habit can be ticked by hand
 *
 * Progress is a ring around the icon; the habit colour lives only in the icon
 * and ring. The name wraps to two lines and the streak sits in the line under
 * it, so nothing overlaps and no control is hidden behind a badge.
 */
export function HabitRow({
  habit, value, streak, onToggle, onStep, onOpenTimer, onOpenValue,
}: HabitRowProps) {
  const v = clampedValue(habit, value);   // display clamps like everything else (R1)
  const ratio = habit.target > 0 ? v / habit.target : 0;
  const done = habit.type === 'boolean' ? v > 0 : ratio >= 1;
  const progress = habit.type === 'boolean' ? (v > 0 ? 1 : 0) : ratio;
  const Icon = nameIcon(habit.icon);
  const unit = habit.unit || 'unit';

  const identity = (
    <>
      <ProgressRing size={RING} stroke={4} progress={progress} color={habit.color}>
        <span className="grid place-items-center rounded-full"
              style={{ width: ICON, height: ICON, background: habit.color }}>
          <Icon size={20} color="#fff" aria-hidden />
        </span>
      </ProgressRing>
      <div className="min-w-0 flex-1 text-left">
        <p className="line-clamp-2 break-words text-sm font-bold text-[var(--color-fg)]">{habit.name}</p>
        <div className="mt-0.5 flex items-start gap-1.5 text-xs">
          <FlameBadge count={streak} className="shrink-0 pt-px" />
          <span className="line-clamp-2 break-words text-[var(--color-subtle)]">{subtext(habit, v)}</span>
        </div>
      </div>
    </>
  );

  return (
    <li className="glass-row isolate">
      <div className="relative flex items-center gap-3 px-3 py-3 xl:gap-2">
        {habit.type === 'quantity' ? (
          // The count area is the exact-value editor. It is the only way to type
          // a number, so it is a real button with the long, specific name.
          <button type="button"
                  aria-label={done
                    ? `Set exact value for ${habit.name}, ${v} of ${habit.target}${habit.unit ? ` ${habit.unit}` : ''}, completed`
                    : `Set exact value for ${habit.name}`}
                  onClick={onOpenValue}
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-2xl text-left xl:gap-2">
            {identity}
          </button>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-3 xl:gap-2">{identity}</div>
        )}

        {habit.type === 'boolean' && <CheckButton habit={habit} done={done} onToggle={onToggle} />}

        {habit.type === 'quantity' && (done
          ? <CheckButton habit={habit} done onToggle={onToggle} />
          : (
            <button type="button" aria-label={`Add one ${unit}`} onClick={() => onStep(1)}
                    className="btn-primary shrink-0 px-5 py-2.5 text-base tabular-nums">
              <span aria-hidden>+1</span>
            </button>
          ))}

        {habit.type === 'timer' && (
          <>
            <button type="button"
                    aria-label={done
                      ? `Open timer for ${habit.name}, ${Math.round(habit.target / 60)} of ${Math.round(habit.target / 60)} minutes, completed`
                      : `Open timer for ${habit.name}`}
                    onClick={onOpenTimer}
                    className={done
                      ? 'grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 border-[var(--color-edge-soft)] bg-[var(--glass-bg)] text-[var(--color-fg)]'
                      : 'btn-primary h-11 w-11 shrink-0 !p-0'}>
              <Play size={18} fill="currentColor" aria-hidden />
            </button>
            <CheckButton habit={habit} done={done} onToggle={onToggle} />
          </>
        )}
      </div>
    </li>
  );
}
