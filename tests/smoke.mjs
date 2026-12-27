// Smoke test: serve the app, fetch every asset, assert core UI hooks exist,
// and unit-test the offline ICS / rescue-plan exporters.
import { spawn } from "node:child_process";
import {
  buildExpiryIcs,
  buildRescuePlan,
  escapeIcsText,
  foldIcsLine,
  remainingUsd,
  burnPerDay,
  formatUsd,
  dealName,
} from "../src/ledger-export.js";

const port = 5219;
const server = spawn("python3", ["-m", "http.server", String(port)], { cwd: new URL("..", import.meta.url).pathname });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (name, ok) => { console.log(`${ok ? "PASS" : "FAIL"} ${name}`); if (!ok) failures++; };

const NOW = Date.UTC(2026, 11, 22, 12, 0, 0);
const DAY = 86400000;
const fixture = [
  {
    id: "later",
    provider: "Keenable",
    title: "100k search requests / month",
    valueUsd: 400,
    remainingPct: 50,
    expiresAt: NOW + 10 * DAY,
    trap: "Resets monthly, unused quota is $0; plan ahead",
    harvested: false,
  },
  {
    id: "soon",
    provider: "Presage SmartSpectra",
    title: "2 months Premium (3,000 credits/mo)",
    valueUsd: 58,
    remainingPct: 100,
    expiresAt: NOW + 2 * DAY,
    trap: "Promo code PRESAGEDEV26 — first 250 only, auto-returns to Free.\nCard not required",
    harvested: false,
  },
  {
    id: "done",
    provider: "Harvested Co",
    title: "Already used",
    valueUsd: 99,
    remainingPct: 10,
    expiresAt: NOW + 1 * DAY,
    trap: "should not appear",
    harvested: true,
  },
  {
    id: "escape",
    provider: "Escape; Lab, Inc\\",
    title: "Credits, with comma",
    valueUsd: 20,
    remainingPct: 100,
    expiresAt: NOW + 5 * DAY,
    trap: "Watch \\ backslash; and comma, plus\nnewline",
    harvested: false,
  },
];

function unfoldIcs(ics) {
  return String(ics).replace(/\r\n[ \t]/g, "");
}

function physicalLines(ics) {
  const text = String(ics);
  if (!text.endsWith("\r\n")) return [];
  return text.slice(0, -2).split("\r\n");
}

try {
  await wait(700);
  const html = await (await fetch(`http://127.0.0.1:${port}/index.html`)).text();
  check("title", html.includes("Grey Cat Deals Ledger"));
  check("board mount", html.includes('id="board"'));
  check("add dialog", html.includes('id="dealDialog"'));
  check("forecast panel", html.includes('id="forecast"'));
  check("calendar export button", html.includes('id="calendarBtn"') && html.includes("Export expiry calendar"));
  check("rescue plan button", html.includes('id="rescueBtn"') && html.includes('aria-controls="rescuePanel"'));
  check("rescue plan panel", html.includes('id="rescuePanel"') && html.includes('id="rescueText"') && html.includes('id="rescueCopyBtn"'));
  check("module app script", html.includes('type="module"') && html.includes('src="src/app.js"'));
  const js = await (await fetch(`http://127.0.0.1:${port}/src/app.js`)).text();
  check("seed deals", js.includes("Nebius Token Factory") && js.includes("Presage"));
  check("urgency logic", js.includes("daysLeft(d) <= 3"));
  check("sentry partner hook", js.includes("__SENTRY_DSN__"));
  check("convex live client", js.includes('convexCall("query", "deals:list"') && js.includes('convexMutate("deals:add"'));
  check("calendar download hook", js.includes("buildExpiryIcs") && js.includes("grey-cat-expiry.ics"));
  check("rescue plan hook", js.includes("buildRescuePlan") && js.includes("copyPlainText"));
  check("clipboard fallback", js.includes("execCommand(\"copy\")") || js.includes("execCommand('copy')"));
  const exportJs = await (await fetch(`http://127.0.0.1:${port}/src/ledger-export.js`)).text();
  check("export module served", exportJs.includes("export function buildExpiryIcs") && exportJs.includes("export function buildRescuePlan"));
  const cfg = await (await fetch(`http://127.0.0.1:${port}/src/config.js`)).text();
  check("convex config slot", cfg.includes("window.CONVEX_URL"));
  const css = await (await fetch(`http://127.0.0.1:${port}/src/styles.css`)).text();
  check("urgent card style", css.includes(".card.urgent"));
  check("rescue panel style", css.includes(".rescue textarea") && css.includes(":focus-visible"));

  check("ics escape specials", escapeIcsText("a\\b;c,d\ne") === "a\\\\b\\;c\\,d\\ne");

  const folded = foldIcsLine("DESCRIPTION:" + "x".repeat(90));
  const foldedParts = folded.split("\r\n");
  check("ics fold continuation", foldedParts.length > 1 && foldedParts[1].startsWith(" "));
  check("ics fold 75 octets", foldedParts.every((line) => new TextEncoder().encode(line).length <= 75));

  const ics = buildExpiryIcs(fixture, { now: NOW });
  const lines = physicalLines(ics);
  const unfolded = unfoldIcs(ics);
  check("ics crlf envelope", ics.startsWith("BEGIN:VCALENDAR\r\n") && ics.endsWith("END:VCALENDAR\r\n"));
  check("ics required props", unfolded.includes("VERSION:2.0") && unfolded.includes("PRODID:-//Grey Cat Deals Ledger//EN"));
  check("ics line length", lines.length > 0 && lines.every((line) => new TextEncoder().encode(line).length <= 75));
  check("ics one event per active deal", (unfolded.match(/BEGIN:VEVENT/g) || []).length === 3);
  check("ics skips harvested", !unfolded.includes("Harvested Co") && !unfolded.includes("should not appear"));
  check("ics all-day expiry dates", unfolded.includes("DTSTART;VALUE=DATE:20261224") && unfolded.includes("DTSTART;VALUE=DATE:20270101"));
  check("ics exclusive dtend", unfolded.includes("DTEND;VALUE=DATE:20261225"));

  const soon = fixture[1];
  const soonSummary = `SUMMARY:${escapeIcsText(`${dealName(soon)} — ${formatUsd(remainingUsd(soon))} left`)}`;
  check("ics summary name and remaining", unfolded.includes(soonSummary));
  check("ics description trap and burn", unfolded.includes("Trap:") && unfolded.includes("Burn rate:") && unfolded.includes(escapeIcsText(`${formatUsd(burnPerDay(soon, NOW))}/day to finish`)));
  check("ics escaped comma in title", unfolded.includes("3\\,000 credits/mo"));
  check("ics escaped provider punctuation", unfolded.includes("Escape\\; Lab\\, Inc\\\\") && unfolded.includes("Credits\\, with comma"));
  check("ics escaped trap newline", unfolded.includes("Card not required") && unfolded.includes("\\nCard not required"));
  check("ics uid and stamp", unfolded.includes("UID:soon@grey-cat-deals-ledger") && unfolded.includes("DTSTAMP:20261222T120000Z"));

  const emptyIcs = buildExpiryIcs([{ ...fixture[2] }], { now: NOW });
  check("ics empty calendar valid", emptyIcs.includes("BEGIN:VCALENDAR") && emptyIcs.includes("END:VCALENDAR") && !emptyIcs.includes("BEGIN:VEVENT"));

  const plan = buildRescuePlan(fixture, { now: NOW });
  const soonIdx = plan.indexOf("Presage SmartSpectra");
  const escapeIdx = plan.indexOf("Escape; Lab, Inc\\");
  const laterIdx = plan.indexOf("Keenable");
  check("rescue excludes harvested", !plan.includes("Harvested Co") && !plan.includes("should not appear"));
  check("rescue sorted by expiry", soonIdx >= 0 && escapeIdx > soonIdx && laterIdx > escapeIdx);
  check("rescue fields present", plan.includes("2026-12-24") && plan.includes("Remaining:") && plan.includes("Per-day burn:") && plan.includes("Trap:"));
  check("rescue remaining and burn", plan.includes(`Remaining: ${formatUsd(remainingUsd(soon))}`) && plan.includes(`Per-day burn: ${formatUsd(burnPerDay(soon, NOW))}/day`));
  check("rescue trap text", plan.includes("Promo code PRESAGEDEV26") && plan.includes("Watch \\ backslash; and comma, plus"));
  check("rescue empty state", buildRescuePlan([], { now: NOW }).includes("No active deals"));

  // Render the offline dashboard across the last full week and the partial week.
  const forecast = {};
  const deals = [27, 28, 29, 30, 31].map((day) => ({
    ...fixture[0], id: String(day), valueUsd: day * 2, expiresAt: NOW + day * DAY,
  }));
  globalThis.window = {};
  Object.defineProperty(globalThis, "localStorage", { value: { getItem: () => JSON.stringify(deals) } });
  globalThis.document = {
    addEventListener() {},
    querySelector: (sel) => sel === "#forecast" ? forecast : { hidden: true, addEventListener() {} },
  };
  const originalNow = Date.now;
  try {
    Date.now = () => NOW;
    await import("../src/app.js");
  } finally {
    Date.now = originalNow;
  }
  const amounts = [...forecast.innerHTML.matchAll(/<b>([^<]+)<\/b>/g)].map(m => m[1]);
  check("forecast includes days 28–30 but not 31", amounts.join(",") === "$0,$0,$0,$27,$87");
} finally {
  server.kill();
}
process.exit(failures ? 1 : 0);
