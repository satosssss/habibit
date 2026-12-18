'use client';
import { Check } from 'lucide-react';
import {
  dismissCompletionToast, holdToast, releaseToast, runToastUndo, useToast,
} from '@/lib/completionToast';

/**
 * The one toast at the bottom of the app (completion spec A2 R2 + UI refresh).
 * A completion celebrates; any other change offers Undo. The outer region
 * ignores pointer events so it can never trap a tap meant for the list behind
 * it; only the card is interactive. Focus is never moved here: the polite
 * status region announces the message instead.
 *
 * Sits at bottom-40 on phones so it clears the floating action button (bottom-24,
 * 56px tall) and the pill nav. The countdown pauses while the card is hovered
 * or focused, so Undo never vanishes under a finger or a screen-reader cursor.
 */
export function CompletionToast() {
  const toast = useToast();
  if (!toast) return null;
  return (
    <div role="status" aria-live="polite"
         data-testid={toast.kind === 'celebrate' ? 'completion-toast' : 'undo-toast'}
         className="pointer-events-none fixed inset-x-0 bottom-40 z-[60] flex justify-center px-4 md:bottom-6">
      <div data-testid="toast-card"
           onMouseEnter={holdToast} onMouseLeave={releaseToast}
           onFocus={holdToast} onBlur={releaseToast}
           className="pointer-events-auto flex max-w-full items-center gap-2 rounded-2xl border-2 border-[var(--color-shadow-ink)] bg-[var(--color-inverse)] py-1.5 pl-4 pr-1.5 text-sm font-semibold text-[var(--color-on-inverse)] shadow-[0_4px_0_var(--color-shadow-ink)] motion-safe:animate-[toast-in_200ms_ease-out]">
        <button type="button" onClick={dismissCompletionToast} aria-label={toast.message}
                className="flex min-h-11 min-w-0 items-center gap-2 text-left">
          <Check size={18} className="shrink-0 text-[var(--color-accent)]" strokeWidth={3} aria-hidden />
          <span className="line-clamp-2 break-words">{toast.message}</span>
        </button>
        {toast.undo && (
          <button type="button" onClick={runToastUndo} className="btn-primary shrink-0 px-4 py-2 text-sm">
            Undo
          </button>
        )}
      </div>
    </div>
  );
}
