'use client';

import { LogIn, LogOut, ShieldCheck, TriangleAlert } from 'lucide-react';
import { getSession, signIn, signOut } from 'next-auth/react';
import { useEffect, useState } from 'react';
import { claimAccountEmail, getProfile } from '@/lib/repo';

interface Account {
  name?: string | null;
  email?: string | null;
  image?: string | null;
}

/**
 * Accounts spec R1/D4, as amended by optional sign-in spec O3/O4. Shows only the
 * three fields the session carries and the switch warning. Signed out, it
 * explains that the app works without an account and offers Google sign-in.
 * `getSession()` is a plain fetch, so this panel needs no provider and a failed
 * read simply means "not signed in".
 */
export function AccountPanel() {
  const [account, setAccount] = useState<Account | null | undefined>(undefined);
  const [storedEmail, setStoredEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void Promise.all([getSession().catch(() => null), getProfile().catch(() => null)])
      .then(async ([session, profile]) => {
        const user = session?.user ?? null;
        let stored = profile?.accountEmail ?? null;
        // O4: a profile made before anyone signed in is claimed by the first account.
        if (user?.email && profile && !stored) {
          if (await claimAccountEmail(user.email).catch(() => false)) stored = user.email;
        }
        if (!alive) return;
        setAccount(user);
        setStoredEmail(stored);
      });
    return () => { alive = false; };
  }, []);

  const startSignIn = async () => {
    setError(null);
    if (!navigator.onLine) {
      setError("You're offline. Sign in when you're back online. Your habits are safe on this device.");
      return;
    }
    setBusy(true);
    try {
      await signIn('google', { callbackUrl: '/settings' });
    } catch {
      setBusy(false);
      setError('Could not start Google sign-in. Check your connection and try again.');
    }
  };

  const switched = Boolean(
    account?.email && storedEmail && account.email !== storedEmail,
  );

  return (
    <section className="mt-6 glass-card p-4">
      <h2 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[var(--color-subtle)]">
        <ShieldCheck size={14} aria-hidden /> Account
      </h2>

      {account === undefined ? (
        <p className="text-sm text-[var(--color-subtle)]">Loading…</p>
      ) : account ? (
        <div className="flex items-center gap-3">
          {account.image ? (
            // eslint-disable-next-line @next/next/no-img-element -- Google avatar, no Image config needed
            <img src={account.image} alt="" width={40} height={40} referrerPolicy="no-referrer"
                 className="h-10 w-10 rounded-full border border-[var(--color-line)]" />
          ) : (
            <span aria-hidden className="grid h-10 w-10 place-items-center rounded-full bg-[var(--color-accent)] font-bold text-[var(--color-on-accent)]">
              {(account.name ?? account.email ?? '?').slice(0, 1).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            {account.name && <p className="truncate text-sm font-semibold">{account.name}</p>}
            {account.email && <p className="truncate text-xs text-[var(--color-subtle)]">{account.email}</p>}
          </div>
        </div>
      ) : (
        <div>
          <p className="text-sm text-[var(--color-subtle)]">
            You&apos;re using Habibit without an account. Your habits are saved on this device.
            Signing in with Google is optional.
          </p>
          <button type="button" onClick={() => void startSignIn()} disabled={busy}
                  className="mt-3 flex min-h-10 items-center gap-2 btn-glass px-4 py-2.5 text-sm font-semibold">
            <LogIn size={15} aria-hidden /> {busy ? 'Opening Google…' : 'Sign in with Google'}
          </button>
          {error && <p role="alert" className="mt-2 text-xs text-[var(--color-danger)]">{error}</p>}
        </div>
      )}
      {switched && (
        <div role="status"
             className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100">
          <p className="flex items-start gap-2">
            <TriangleAlert size={14} aria-hidden className="mt-0.5 shrink-0" />
            <span>
              This browser&apos;s habits were set up with <strong>{storedEmail}</strong>. You are
              signed in as <strong>{account?.email}</strong>, and this device shares one set of
              data. Export and reset your data below to start clean.
            </span>
          </p>
        </div>
      )}

      {account && (
        <>
          <button type="button" onClick={() => void signOut({ callbackUrl: '/login' })}
                  className="mt-3 flex min-h-10 items-center gap-2 btn-glass px-4 py-2.5 text-sm font-semibold">
            <LogOut size={15} aria-hidden /> Sign out
          </button>
          <p className="mt-2 text-xs text-[var(--color-subtle)]">
            Signing out leaves your habits on this device.
          </p>
        </>
      )}
    </section>
  );
}
