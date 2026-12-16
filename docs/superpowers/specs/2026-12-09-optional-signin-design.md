# Optional sign-in — design
Date: 2026-12-09
Status: binding for implementation
Supersedes: accounts spec R1 ("every page needs a session") and the `/api/recommend` 401 rule.
Depends on: offline foundation (service worker, `modifiedAt`, tombstones).

## Goal
Anyone can open Habibit and use every screen without an account. Google sign-in
stays available as an optional step in Settings, because the planned cloud sync
needs an identity to key a user's data by.

## Non-goals
- No sync, no Supabase, no new storage. Habits stay in Dexie on the device.
- No new auth provider and no change to the Auth.js session shape.
- No removal of the Account panel; it changes from required to optional.

## Decisions
- **O1 — No gate.** `src/middleware.ts` and the `authorized` callback are deleted.
  Nothing redirects to `/login`. `/login` remains as a page a user can choose to visit.
- **O2 — First visit.** `/` redirects to `/welcome` (was `/home`). `/welcome` already
  routes: no local profile → `/onboarding`, profile → `/home`. This is what login used
  to do through its callback, so a new anonymous visitor still gets onboarding.
- **O3 — Account panel.** Signed out it explains that the app works without an
  account and offers "Sign in with Google" (needs a connection; offline it says so).
  Signed in it is unchanged: name, email, Sign out.
- **O4 — Claiming the device.** The profile's `accountEmail` stays `null` for an
  anonymous user. If that user later signs in, the Account panel records the email
  once (`claimAccountEmail`), only when it is still `null`, without touching
  `updatedAt`. This keeps the "different account on this device" warning correct.
- **O5 — Sign-out keeps offline pages.** Pages are identical for everyone now (no
  per-user HTML), so sign-out no longer clears the page cache. Sign-out still never
  touches habit data.
- **O6 — Service worker.** `/welcome` joins the warmed routes. Warming no longer skips
  `/login`'s origin page, because a signed-out visit is a normal visit. `/login` itself
  is still never stored.
- **O7 — AI suggestions.** The client already tries the on-device model first and falls
  back to `/api/recommend`. That endpoint now accepts anonymous callers under tighter
  limits, because it spends the owner's Gemini quota:
  - signed in: 10 per hour per account (unchanged);
  - anonymous: 5 per hour per client IP (`x-forwarded-for`, first hop);
  - all callers: 150 per hour per server instance;
  - body capped at 32 000 characters (413 above that);
  - a browser request whose `Sec-Fetch-Site` is not `same-origin` is refused (403).
  The limiter is in memory and best effort; it prunes expired keys so memory stays bounded.
- **O8 — Missing auth config never breaks anonymous use.** If `auth()` throws (for
  example no `AUTH_SECRET` is set), the route treats the caller as anonymous.

## Test plan
- Route: anonymous allowed; per-IP, per-account and global limits; separate buckets;
  `auth()` throwing; 413; 403 cross-site; `x-forwarded-for` parsing; pruning.
- Account panel: signed-out view and sign-in call, offline message, claim-once behaviour,
  sign-out no longer clears the page cache.
- Login screen: a "continue without an account" link that goes to `/welcome`.
- `/` redirects to `/welcome`; `claimAccountEmail` unit tests; offline routes include `/welcome`.
- Real browser: no cookie → `/home` loads (no redirect), `/` reaches onboarding, offline still works.
