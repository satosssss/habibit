# Product
<!-- impeccable:product-schema 1 -->
## Platform
web

## Users
- **The owner, who builds and uses Habibit every day.**
- **The owner's girlfriend.** The cycle tracker exists for her: she wants to track her period and understand her mood swings.
- **Anyone who wants to build daily habits without an account or a subscription.** Usually on a phone, sometimes with a poor or no connection.

## Product Purpose
Habibit helps a person show up for small daily habits and see honestly how it is going. It works on a phone, offline, with no account. The opt-in cycle tracker helps a person log her period, predict the next one from her own cycles, and notice how her mood changes through the cycle.
Success: checking off a habit takes one tap, a slip is always undoable, the history is trustworthy, and nobody feels judged for a missed day.

## Positioning
A habit tracker that keeps your data on your own device, works with no connection and no sign-in, and never shames you. A neighbouring product that needs an account or a server could not truthfully claim that. The cycle tracker is private to the device by design.

## Operating Context
- Used mostly on a phone, many times a day, in short moments (checking a habit off, glancing at a streak).
- Opened with no connection as often as with one; every screen and every write must work offline.
- The cycle tracker is used privately, over months, by one person who logs when she remembers.
- Production is a Vercel deployment of this repo; the owner also reviews changes on localhost.

## Capabilities and Constraints
- **Screens:** Home (today), Habits, Calendar, Insights, Settings. Calendar has Month and Week, and Cycle only when switched on. Challenges, a Coach and Badges also exist.
- **Terms in use:** habit, entry, streak, intention, category, archive (a pause period, never a flag), Undo, Start of period, Log a period, predicted period, expected period.
- **Data:** stored in the browser (IndexedDB). No sync between devices yet; cloud sync is planned, not specified.
- **Sign-in and AI are optional.** Nothing may be gated behind sign-in. AI habit suggestions are optional.
- **Cycle tracker:** off by default, switched on in Settings. Its log is never synced, exported or sent to AI. Fertile and lower-fertility days are estimates, "not birth control", and no day is ever called "safe".
- **Behaviour already decided:** one primary action per habit row (a check, a +1 for counts, or Play for timers); an Undo pill after reversible changes; archiving by pause periods so history is never rewritten.
- **Open decisions:**
  - Is Habibit a personal app for the owner and his girlfriend, or something to offer to the public? This decides how much to design for strangers (onboarding, trust, store-style polish).
  - Should the four cat mascots stay central to the brand, or be optional decoration?
  - What voice should the habit side of the app have? The cycle side is settled: calm, plain, non-clinical.

## Brand Commitments
- **Name:** Habibit, and only that name. Grit and Habitz were references for ideas; they are credited as inspiration and are not affiliated. Do not copy their colours or features.
- **Voice:** warm and plain, never shaming. A missed day or a late period is normal, said calmly, with no scolding.
- **Mascots:** four cats with fixed roles (Cream Persian, White cat, Orange tabby, Brown tabby). The owner supplied reference sheets but no art files. Do not draw or trace them.
- **Established structure to keep:** the five phone tabs, and Insights and Calendar, which the owner asked to keep.
- Colour and type decisions already made live in `.kiro/steering/ui-design.md`; they are not restated here.

## Evidence on Hand
- Design decisions and the reasons behind them: `docs/superpowers/specs/` (dated specs) and `.kiro/steering/ui-design.md`.
- Performance measurements: `docs/PERF.md`.
- No mascot art files, no photographs, no real user testimonials, usage data or press exist. Do not invent any.

## Product Principles
1. **The person's data is theirs.** It stays on their device, works offline, and needs no account. Anything beyond that is opt-in.
2. **Make the common thing one tap, and every slip reversible.** Undo beats confirmation dialogs.
3. **Be honest and calm.** Show real progress, never shame a miss, and never claim certainty a prediction cannot have.
4. **Private by default.** Sensitive features, such as the cycle tracker, start off and stay on the device.
5. **Keep it simple.** One primary action per screen or card; the common path first, advanced options one level deeper.

## Accessibility & Inclusion
- Target WCAG 2.2 AA.
- Touch targets of at least 44px, with space between neighbours. Known gap: about 14 icon buttons are 40px.
- State is never shown by colour alone: a completed habit, a missed day and every cycle state also carry a shape or text.
- Visible keyboard focus, reduced-motion support, and layouts that survive 200% text zoom.
- Plain language; readable on small phones down to 320px wide.
