# Build Break — build log

## Entry
- **App:** Grey Cat Deals Ledger — track free credits / trials / quotas before they expire
- **Builder:** Ameon (@Jasosonso), solo
- **Stack:** Convex (realtime DB + cron) · Sentry (partner, error reporting) · AssemblyAI (partner, voice-to-deal)
- **Live URL:** https://80058-jason.github.io/grey-cat-deals-ledger/ (GitHub Pages, verified loading 2026-12-20; local demo mode until Convex deployment URL is set in `src/config.js`)
- **Repo:** https://github.com/80058-JASON/grey-cat-deals-ledger (public, published 2026-12-20)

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

- **2026-12-22** — Week 2 iteration: expiry-calendar `.ics` export (one all-day
  event per active deal, escaped/folded per RFC 5545) + copyable rescue plan
  sorted by expiry. Pure logic in `src/ledger-export.js`, smoke tests 42/42 PASS.
  Still local demo mode on the live URL until Convex deployment is unblocked;
  no partner integration is faked.

## Evidence of partner use
- Convex: `convex/schema.ts`, `convex/deals.ts`, `convex/crons.ts`
- Sentry: `src/app.js` → `initSentry()` + `reportError()`
- AssemblyAI: `convex/voice.ts` → `transcribeDealNote` action

## Next
- 2026-12-20: repo published + GitHub Pages live (verified loading, local
  demo mode). Convex dashboard sign-in blocked (`policy_denied`, support
  email drafted, awaiting approval) — deploy + set `window.CONVEX_URL` in
  `src/config.js` once unblocked, then re-verify live mode.
- Submit at buildbreak.sh/submit in Week 2 (Dec 21–27, closes Sun
  11:59 PM PT). Do not submit to Week 1.
- Iterate weekly: voice capture UI, WorkOS auth, shareable public board.
