import { stripDays, todayKey } from './dates';

const WARMED_KEY = 'habibit:offline-warmed';

/**
 * Screens that should open offline. Redirect-only routes (/stats, /today) are
 * left out on purpose: the worker never stores redirected responses.
 */
export const OFFLINE_ROUTES = [
  '/welcome',
  '/onboarding',
  '/home',
  '/habits',
  '/calendar',
  '/insights',
  '/challenges',
  '/settings',
  '/add-habit',
] as const;

/** App screens plus the seven days of the Home date strip (/today/<date>). */
export function offlineWarmPaths(today: string = todayKey()): string[] {
  return [...OFFLINE_ROUTES, ...stripDays(today).map((day) => `/today/${day}`)];
}

/**
 * Asks the service worker to fetch and store the app pages. Runs at most once
 * per day per tab session; the marker is only set once a worker is actually
 * active, so a first visit that races the worker's install retries next load.
 */
export function warmOfflinePages(
  registration: ServiceWorkerRegistration,
  today: string = todayKey(),
): void {
  const worker = registration.active;
  if (!worker) return;
  try {
    if (sessionStorage.getItem(WARMED_KEY) === today) return;
    worker.postMessage({ type: 'warm-pages', paths: offlineWarmPaths(today) });
    sessionStorage.setItem(WARMED_KEY, today);
  } catch {
    // sessionStorage can throw in locked-down browsers; offline pages are best-effort
  }
}
