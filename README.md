# 🐈‍⬛ Grey Cat Deals Ledger

**Free money expires. The cat doesn't forget.**

Every builder is sitting on a pile of free credits, trials and quotas — and most
of it evaporates unused because nobody tracks the expiry dates. Grey Cat Deals
Ledger is a realtime board that prices what's still on your table, red-flags
anything dying within 3 days, tells you the daily burn rate needed to finish
each deal, and forecasts the next 30 days of expiring value.

Built for **Build Break** (Convex × partners, Dec 14 – Jan 15).

**Live:** https://80058-jason.github.io/grey-cat-deals-ledger/ · **Repo:** https://github.com/80058-JASON/grey-cat-deals-ledger

![Desktop](shot-desktop.png)

## Features
- 🔴 **3-day red flag** — urgent deals surface first, with a top alert banner
- 💸 **Value at risk** — remaining dollars per deal, total on the table, harvested total
- 🔥 **Burn rate** — "$29/day to finish" so you know if you're actually going to use it
- 📉 **30-day expiry forecast** — weekly bars of value that dies if you do nothing
- ⚠️ **Trap notes** — auto-renewals, reset days, shared-pool drains, written on the card
- 📋 **One-click weekly digest** — copy-paste summary for chat / notes / X
- 📅 **Expiry calendar export** — one-click `.ics` download, one all-day event per active deal on its expiry date, trap + burn rate in the description
- 🛟 **Rescue plan** — copyable action list sorted by expiry: date, deal, remaining value, per-day burn, trap
- 🔎 Search, kind filters, sort by expiry / value / burn rate, keyboard `/` to search
- 📱 Responsive, dark, screenshot-friendly

## Stack (Build Break requirements)
- **Convex** — realtime backend: `convex/schema.ts`, reactive `list` query,
  `add/spend/toggleHarvested/remove` mutations, and a **Monday 9:00 PT cron**
  (`convex/crons.ts`) that snapshots the weekly digest — same moment the next
  Build Break prize box opens.
- **Sentry** (partner) — browser error reporting, initialised when a DSN is set
  (`window.__SENTRY_DSN__`), no-op otherwise.
- **AssemblyAI** (partner) — `convex/voice.ts` action: voice-note → transcript
  for hands-free deal capture. Requires `ASSEMBLYAI_API_KEY` on the deployment;
  fails loudly with setup instructions instead of faking results.

The UI also runs **fully offline** (localStorage demo mode) so anyone can open
it with zero accounts — the badge in the header says which mode you're in.

## Run locally
```bash
npm run dev          # http://localhost:5210  (demo mode, no accounts)
npm test             # smoke tests
```

## Deploy (live URL)
```bash
npm install
npx convex dev       # creates a Convex project, writes .env.local (needs Convex login)
npx convex deploy    # production backend
npx convex env set ASSEMBLYAI_API_KEY <key>   # optional, voice-to-deal
# host the static frontend anywhere (GitHub Pages / Vercel / Netlify):
#   publish index.html + src/ as-is
```
Set `window.__SENTRY_DSN__` in `index.html` to enable Sentry.

## Why this wins a week
It's not a todo clone: it's priced, dated, and opinionated about *your* free
money — seeded with real deals (Nebius, Presage, Keenable, ComputeSDK…) and
the exact traps attached to each. Convex realtime + cron digest is the core
loop, not a checkbox.
