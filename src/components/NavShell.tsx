'use client';

import { BarChart3, CalendarDays, Flame, House, ListChecks, Plus, Settings, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { celebrateWins } from '@/lib/challengeWin';
import { celebrateBadges } from '@/lib/badgeUnlock';
import { ensureDb } from '@/lib/db';
import { requestPersistentStorage } from '@/lib/persistence';
import { clampLegacyEntries, evaluateBadges, evaluateChallenges, pruneOrphans } from '@/lib/repo';
import { seedIfEmpty } from '@/lib/seed';
import { reportWriteError } from '@/lib/writeError';
import { BadgeToast } from './BadgeToast';
import { ChallengeWinOverlay } from './ChallengeWinOverlay';
import { CompletionToast } from './CompletionToast';
import { BackgroundScene } from './BackgroundScene';
import { ConnectionStatus } from './ConnectionStatus';
import { WriteErrorBanner } from './WriteErrorBanner';

const TABS = [
  { href: '/home', label: 'Home', Icon: House },
  { href: '/habits', label: 'Habits', Icon: ListChecks },
  { href: '/calendar', label: 'Calendar', Icon: CalendarDays },
  { href: '/insights', label: 'Insights', Icon: BarChart3 },
  { href: '/settings', label: 'Settings', Icon: Settings },
] as const;

const linkClass = (active: boolean) =>
  [
    'flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium transition-colors',
    active
      ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)]'
      : 'text-[var(--color-subtle)] hover:bg-[var(--color-muted)] hover:text-[var(--color-fg)]',
  ].join(' ');

export function NavShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // '/home' is special: the per-day view /today/<date> is Home content (spec R1)
  const isActive = (href: string) =>
    href === '/home'
      ? pathname === '/home' || pathname.startsWith('/today')
      : pathname === href || pathname.startsWith(`${href}/`);
  const showFab = pathname === '/home' || pathname.startsWith('/today') || pathname === '/habits';
  const [degraded, setDegraded] = useState(false);

  useEffect(() => {
    void ensureDb().then((s) => {
      setDegraded(s === 'degraded');
      if (s === 'ok') void requestPersistentStorage();   // best effort: keep the data through storage pressure
      void pruneOrphans().catch(reportWriteError);   // stray entries never reach stats
      void clampLegacyEntries().catch(reportWriteError);   // spec R1 §2.3 boot migration
      // Seed BEFORE evaluating: on a fresh install the seed rows carry 13 weeks
      // of history, so boot must see them — otherwise the first badges (and any
      // challenge outcome) would wait for the user's first write.
      void seedIfEmpty()   // idempotent: returns immediately once the marker is claimed
        .then(() => evaluateChallenges())
        // Genuine transitions only: evaluateChallenges returns rows that changed
        // active → won THIS call (and fix 4 keeps racing passes from double-
        // returning), so a weekend win that matured while the app was closed
        // celebrates here at boot — never a replay of an already-won row.
        .then(celebrateWins)
        // Badges spec R4: run AFTER challenges so a win that just landed can
        // award its badge in the same pass. evaluateBadges returns only new
        // rows, so an already-earned badge never replays on boot.
        .then(() => evaluateBadges())
        .then(celebrateBadges)
        .catch(reportWriteError);
    }).catch(reportWriteError);
  }, []);

  return (
    <div className="min-h-dvh md:flex">
      <BackgroundScene />
      {/* Tablet icon rail / desktop sidebar */}
      <nav
        aria-label="Primary"
        className="sticky top-0 hidden h-dvh shrink-0 flex-col gap-1 border-r border-[var(--color-line)] p-3 md:flex md:w-[72px] xl:w-[240px] glass-nav"
      >
        {/* Wordmark only in the labelled sidebar; flame only in the icon rail */}
        <div className="mb-4 hidden items-center gap-2 px-2 xl:flex">
          <Flame className="text-[var(--color-accent)]" size={22} aria-hidden />
          <span className="font-display text-lg font-extrabold tracking-tight">Habibit</span>
        </div>
        <div className="mb-4 grid place-items-center xl:hidden">
          <Flame className="text-[var(--color-accent)]" size={22} aria-hidden />
        </div>
        <Link href="/add-habit" title="Add habit" aria-label="Add habit"
              className="btn-primary mb-4 gap-2 px-3 text-sm xl:justify-start">
          <Plus size={18} aria-hidden />
          <span className="hidden xl:inline">Add habit</span>
        </Link>
        {TABS.map(({ href, label, Icon }) => (
          <Link key={href} href={href} aria-current={isActive(href) ? 'page' : undefined}
                className={linkClass(isActive(href))} title={label}>
            <Icon size={20} aria-hidden />
            <span className="hidden xl:inline">{label}</span>
          </Link>
        ))}
      </nav>

      <div className={`min-w-0 flex-1 md:pb-0 ${showFab ? 'pb-40' : 'pb-24'}`}>
        <ConnectionStatus />
        <WriteErrorBanner />
        <CompletionToast />
        <BadgeToast />
        <ChallengeWinOverlay />
        {degraded && (
          <p role="alert"
             className="m-3 flex items-start gap-2 rounded-2xl glass-card px-4 py-3 text-sm">
            <TriangleAlert size={16} className="mt-0.5 shrink-0 text-[var(--color-accent-ink)]" aria-hidden />
            <span>Storage is unavailable (private browsing?), so changes will be lost when you close this tab.</span>
          </p>
        )}
        {children}
        {showFab && (
          <Link href="/add-habit" aria-label="Add a habit"
                className="fixed bottom-24 right-4 z-40 grid h-14 w-14 place-items-center rounded-full border-2 border-[var(--color-shadow-ink)] bg-[var(--color-accent)] text-[var(--color-on-accent)] shadow-[0_4px_0_var(--color-shadow-ink)] transition-transform active:translate-y-[3px] active:shadow-[0_1px_0_var(--color-shadow-ink)] md:hidden">
            <Plus size={22} aria-hidden />
          </Link>
        )}
      </div>

      {/* Phone: floating pill (UI refresh). Same five tabs and labels as before. */}
      <nav aria-label="Primary"
           className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 flex items-center gap-1 rounded-full border-2 border-[var(--color-edge)] p-1.5 shadow-[0_4px_0_var(--color-shadow-ink)] md:hidden glass-nav">
        {TABS.map(({ href, label, Icon }) => (
          <Link key={href} href={href} aria-current={isActive(href) ? 'page' : undefined}
                className={`flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-full px-1 text-[11px] font-semibold transition-colors ${
                  isActive(href)
                    ? 'bg-[var(--color-accent)] text-[var(--color-on-accent)]'
                    : 'text-[var(--color-subtle)]'
                }`}>
            <Icon size={20} aria-hidden />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
