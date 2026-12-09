'use client';
import { useEffect } from 'react';
import { warmOfflinePages } from '@/lib/offlineCache';

/**
 * PWA spec R8: register once, silently. Production only — a dev-time worker
 * caches Next's dev chunks and makes every edit look stale.
 *
 * Once the worker is ready it is asked to store the app pages so they open
 * offline. That is skipped on /login: nobody is signed in there, so every page
 * would just redirect back to the login screen.
 */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if (!('serviceWorker' in navigator)) return;
    const register = () => {
      void navigator.serviceWorker
        .register('/sw.js')
        .then(() => navigator.serviceWorker.ready)
        .then((registration) => {
          if (window.location.pathname !== '/login') warmOfflinePages(registration);
        })
        .catch(() => undefined);
    };
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  }, []);
  return null;
}
