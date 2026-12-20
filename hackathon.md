# Build Break — build log

## Entry
- **App:** Grey Cat Deals Ledger — track free credits / trials / quotas before they expire
- **Builder:** Ameon (@Jasosonso), solo
- **Stack:** Convex (realtime DB + cron) · Sentry (partner, error reporting) · AssemblyAI (partner, voice-to-deal)
- **Live URL:** _pending deploy (see README → Deploy)_
- **Repo:** _pending publish_

## Why
Builders hoard free credits and trials, then watch them expire. This board
prices the remaining value, red-flags anything dying within 3 days, computes
the daily burn rate needed to finish each deal, and forecasts 30 days of
expiring value. Seeded with real deals and their real traps (auto-renewals,
monthly resets, shared-pool drains).

## Timeline
- **2026-12-20** — Concept locked (fits builder deal-hunting persona; Convex
  realtime + Monday cron digest is the core loop, not a checkbox).
- **2026-12-20** — UI built: stats, urgent banner, filters/search/sort, deal
  cards with burn rate + trap notes, 30-day forecast, add-deal dialog,
  copyable weekly digest. Offline demo mode (localStorage) so judges need no
  accounts; header badge shows current mode.
- **2026-12-20** — Convex backend: schema with `by_owner_expiry` index,
  reactive list query, add/spend/harvest/remove mutations, weekly digest
  internal mutation + Monday 17:00 UTC cron.
- **2026-12-20** — Partner integrations: Sentry browser init (DSN-gated),
  AssemblyAI transcription action in `convex/voice.ts` (key-gated, fails
  loudly, never fakes).
- **2026-12-20** — Smoke tests 8/8 PASS; desktop + mobile screenshots taken
  and visually reviewed; button-wrap defect fixed.

## Evidence of partner use
- Convex: `convex/schema.ts`, `convex/deals.ts`, `convex/crons.ts`
- Sentry: `src/app.js` → `initSentry()` + `reportError()`
- AssemblyAI: `convex/voice.ts` → `transcribeDealNote` action

## Next
- Deploy Convex + static host, publish repo, submit at buildbreak.sh/submit
  (Week 2: Dec 21–27, closes Sun 11:59 PM PT).
- Iterate weekly: voice capture UI, WorkOS auth, shareable public board.
