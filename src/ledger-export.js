"use strict";
/* Pure export helpers for Grey Cat Deals Ledger.
   Node-testable: no DOM, no network, no credentials. */

const DAY = 86400000;

export function remainingUsd(deal) {
  const value = Number(deal?.valueUsd) || 0;
  const pct = Number(deal?.remainingPct) || 0;
  return value * pct / 100;
}

export function daysLeft(deal, now = Date.now()) {
  return Math.ceil((Number(deal?.expiresAt) - now) / DAY);
}

export function burnPerDay(deal, now = Date.now()) {
  const left = remainingUsd(deal);
  const days = daysLeft(deal, now);
  return days > 0 ? left / days : left;
}

export function formatUsd(n) {
  const value = Number(n) || 0;
  return "$" + value.toLocaleString("en-US", { maximumFractionDigits: value < 100 ? 2 : 0 });
}

export function dealName(deal) {
  const provider = String(deal?.provider ?? "").trim();
  const title = String(deal?.title ?? "").trim();
  if (provider && title) return `${provider} — ${title}`;
  return provider || title || "Untitled deal";
}

export function expiryDateUtc(deal) {
  const ts = Number(deal?.expiresAt);
  if (!Number.isFinite(ts)) return "";
  return new Date(ts).toISOString().slice(0, 10);
}

export function activeDeals(deals) {
  return (Array.isArray(deals) ? deals : []).filter((d) => d && !d.harvested);
}

export function sortByExpiry(deals) {
  return [...deals].sort((a, b) => {
    const delta = Number(a.expiresAt) - Number(b.expiresAt);
    if (delta) return delta;
    return dealName(a).localeCompare(dealName(b));
  });
}

/** RFC 5545 TEXT escaping: backslash, semicolon, comma, newlines. */
export function escapeIcsText(value) {
  return String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\n|\r/g, "\\n");
}

/** Fold a content line at 75 octets; continuation lines start with a space. */
export function foldIcsLine(line) {
  const text = String(line ?? "");
  const encoder = new TextEncoder();
  if (encoder.encode(text).length <= 75) return text;

  const parts = [];
  let current = "";
  let currentBytes = 0;
  let limit = 75;

  for (const char of text) {
    const size = encoder.encode(char).length;
    if (current && currentBytes + size > limit) {
      parts.push(current);
      current = char;
      currentBytes = size;
      limit = 74;
    } else {
      current += char;
      currentBytes += size;
    }
  }
  if (current) parts.push(current);
  return parts.join("\r\n ");
}

export function formatIcsUtcStamp(ms) {
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, "0");
  return (
    d.getUTCFullYear() +
    pad(d.getUTCMonth() + 1) +
    pad(d.getUTCDate()) +
    "T" +
    pad(d.getUTCHours()) +
    pad(d.getUTCMinutes()) +
    pad(d.getUTCSeconds()) +
    "Z"
  );
}

export function formatIcsDate(isoDate) {
  return String(isoDate || "").replace(/-/g, "");
}

function nextUtcDate(isoDate) {
  const [y, m, d] = String(isoDate).split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + 1));
  return next.toISOString().slice(0, 10);
}

function icsUid(deal, index) {
  const raw = String(deal?.id ?? deal?._id ?? `deal-${index}`).replace(/[^A-Za-z0-9._-]/g, "-");
  return `${raw || `deal-${index}`}@grey-cat-deals-ledger`;
}

function eventDescription(deal, now) {
  const trap = String(deal?.trap ?? "").trim() || "none";
  const burn = `${formatUsd(burnPerDay(deal, now))}/day to finish`;
  return `Trap: ${trap}\nBurn rate: ${burn}`;
}

function eventSummary(deal) {
  return `${dealName(deal)} — ${formatUsd(remainingUsd(deal))} left`;
}

function pushFolded(lines, content) {
  lines.push(foldIcsLine(content));
}

/**
 * Build a VCALENDAR with one all-day VEVENT per non-harvested deal,
 * placed on that deal's UTC expiry date.
 */
export function buildExpiryIcs(deals, { now = Date.now() } = {}) {
  const stamp = formatIcsUtcStamp(now);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Grey Cat Deals Ledger//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Grey Cat deal expiries",
  ];

  const active = sortByExpiry(activeDeals(deals));
  active.forEach((deal, index) => {
    const iso = expiryDateUtc(deal);
    if (!iso) return;
    const start = formatIcsDate(iso);
    const end = formatIcsDate(nextUtcDate(iso));
    lines.push("BEGIN:VEVENT");
    pushFolded(lines, `UID:${icsUid(deal, index)}`);
    lines.push(`DTSTAMP:${stamp}`);
    lines.push(`DTSTART;VALUE=DATE:${start}`);
    lines.push(`DTEND;VALUE=DATE:${end}`);
    pushFolded(lines, `SUMMARY:${escapeIcsText(eventSummary(deal))}`);
    pushFolded(lines, `DESCRIPTION:${escapeIcsText(eventDescription(deal, now))}`);
    lines.push("END:VEVENT");
  });

  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

/**
 * Plain-text rescue plan: one action per non-harvested deal, soonest expiry first.
 * Fields: date, deal, remaining, per-day burn, trap.
 */
export function buildRescuePlan(deals, { now = Date.now() } = {}) {
  const active = sortByExpiry(activeDeals(deals));
  const lines = [
    "Grey Cat Deals Ledger — rescue plan",
    "Sorted by expiry. Finish the earliest deal first.",
    "",
  ];

  if (!active.length) {
    lines.push("No active deals. Add a deal or un-harvest one before value expires.");
    return lines.join("\n");
  }

  active.forEach((deal, index) => {
    const date = expiryDateUtc(deal) || "unknown-date";
    const remaining = formatUsd(remainingUsd(deal));
    const burn = `${formatUsd(burnPerDay(deal, now))}/day`;
    const trap = String(deal?.trap ?? "").trim() || "none";
    lines.push(`${index + 1}. ${date} — ${dealName(deal)}`);
    lines.push(`   Remaining: ${remaining}`);
    lines.push(`   Per-day burn: ${burn}`);
    lines.push(`   Trap: ${trap}`);
    lines.push("");
  });

  const total = active.reduce((sum, deal) => sum + remainingUsd(deal), 0);
  lines.push(`Total remaining: ${formatUsd(total)}`);
  lines.push(`${active.length} active deal(s).`);
  return lines.join("\n").trimEnd() + "\n";
}
