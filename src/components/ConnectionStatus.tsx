'use client';
import { CloudOff, Wifi } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

function subscribe(onChange: () => void) {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

/** Server and hydration render assume online, so the markup always matches. */
function useOnline(): boolean {
  return useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
}

const BACK_ONLINE_MS = 3000;

/**
 * Offline foundation: tells the user their changes are safe while offline and
 * confirms when the connection returns. The live region stays mounted (empty
 * while online) because screen readers only announce changes to a region that
 * already exists.
 */
export function ConnectionStatus() {
  const online = useOnline();
  const [backOnline, setBackOnline] = useState(false);
  const wasOffline = useRef(false);

  useEffect(() => {
    if (!online) {
      wasOffline.current = true;
      setBackOnline(false);
      return;
    }
    if (!wasOffline.current) return;
    wasOffline.current = false;
    setBackOnline(true);
    const id = window.setTimeout(() => setBackOnline(false), BACK_ONLINE_MS);
    return () => window.clearTimeout(id);
  }, [online]);

  return (
    <div role="status" aria-live="polite">
      {!online && (
        <p className="m-3 flex items-start gap-2 rounded-2xl glass-card px-4 py-3 text-sm">
          <CloudOff size={16} className="mt-0.5 shrink-0 text-[var(--color-accent-ink)]" aria-hidden />
          <span>You&apos;re offline. Changes are saved on this device.</span>
        </p>
      )}
      {online && backOnline && (
        <p className="m-3 flex items-start gap-2 rounded-2xl glass-card px-4 py-3 text-sm">
          <Wifi size={16} className="mt-0.5 shrink-0 text-[var(--color-accent-ink)]" aria-hidden />
          <span>Back online.</span>
        </p>
      )}
    </div>
  );
}
