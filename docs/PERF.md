# Performance ledger

Measured in headless Chrome against a production build, CPU throttled 4x (a mid-range phone), 12 habits with
about 80% of days completed. Medians of 3 runs. Every attempt is listed, kept or reverted, so a dead idea is not run twice.
Budget: first-load JS under 200 kB gzipped (all routes are 103 to 183 kB); a tap should update the UI within 200 ms (INP "good").

## Baseline (main at 2aa19e9)
| History | Home load | Habits | Calendar | Insights | Tap to UI |
|---|---|---|---|---|---|
| 1 year, 3.5k entries | 390 ms | 219 ms | 253 ms | 519 ms | 67 ms |
| 5 years, 17.5k entries | 921 ms | 278 ms | 324 ms | 1033 ms | **277 ms** |

Pure computation is not the cost: `buildDayStats` over 5 years is about 20 ms and `analyzeCycle` about 4 ms unthrottled.
The profile of a tap at 5 years showed the time in native IndexedDB reads: every write re-read the whole history.

## Attempts
| Idea | Baseline to result | Verdict | Why |
|---|---|---|---|
| Read history in two live queries (before today, and today) via `useEntriesRange`, used by Home, Habits, Challenges and the challenge strip | tap 5y: 277 ms to 109 ms; tap 1y: 67 ms to 36 ms; page loads unchanged | **kept** | Dexie re-runs a live query only when a write falls inside its date range, so ticking today no longer re-reads the history. |

## Measured, not pursued
- Home and Insights loads (about 0.9 s and 1.0 s at 5 years on a 4x slower CPU): one read of the full history, linear in its size.
  Within budget for realistic use; revisit if real users report slowness (the next step would be a stored daily summary).
- JS bundle: already under budget, no change.

## How to re-measure
Seed 12 habits and entries into the `habibit` IndexedDB, throttle the CPU 4x with `Emulation.setCPUThrottlingRate`, restart Chrome
before each measurement, and time page load to first rows and click to DOM change (a `MutationObserver` on the row).
