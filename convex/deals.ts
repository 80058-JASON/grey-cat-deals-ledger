import { query, mutation, internalMutation } from "./_generated/server";
import { v } from "convex/values";

const DAY = 86_400_000;

/** Live board: reactive query — every device updates the moment a deal changes. */
export const list = query({
  args: { owner: v.string() },
  handler: async (ctx, { owner }) =>
    ctx.db.query("deals").withIndex("by_owner_expiry", (q) => q.eq("owner", owner)).collect(),
});

export const add = mutation({
  args: {
    owner: v.string(), provider: v.string(), title: v.string(),
    kind: v.union(v.literal("credits"), v.literal("trial"), v.literal("quota")),
    valueUsd: v.number(), remainingPct: v.number(), expiresAt: v.number(),
    url: v.optional(v.string()), trap: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { valueUsd, remainingPct, expiresAt } = args;
    if (!Number.isFinite(valueUsd) || valueUsd < 0) throw new Error("valueUsd must be finite and non-negative");
    if (!(remainingPct >= 0 && remainingPct <= 100)) throw new Error("remainingPct must be between 0 and 100");
    if (Number.isNaN(new Date(expiresAt).getTime())) throw new Error("expiresAt must be a valid timestamp");
    return ctx.db.insert("deals", { ...args, harvested: false });
  },
});

export const spend = mutation({
  args: { id: v.id("deals"), pct: v.number() },
  handler: async (ctx, { id, pct }) => {
    const deal = await ctx.db.get(id);
    if (!deal) throw new Error("deal not found");
    if (!Number.isFinite(pct) || pct < 0) throw new Error("pct must be finite and non-negative");
    const remainingPct = Math.max(0, deal.remainingPct - pct);
    await ctx.db.patch(id, { remainingPct, harvested: remainingPct === 0 || deal.harvested });
  },
});

export const toggleHarvested = mutation({
  args: { id: v.id("deals") },
  handler: async (ctx, { id }) => {
    const deal = await ctx.db.get(id);
    if (!deal) throw new Error("deal not found");
    await ctx.db.patch(id, { harvested: !deal.harvested });
  },
});

export const remove = mutation({
  args: { id: v.id("deals") },
  handler: async (ctx, { id }) => ctx.db.delete(id),
});

/** Called by the Monday cron (convex/crons.ts): snapshot what dies this week. */
export const buildWeeklyDigest = internalMutation({
  args: { owner: v.string() },
  handler: async (ctx, { owner }) => {
    const deals = await ctx.db.query("deals")
      .withIndex("by_owner_expiry", (q) => q.eq("owner", owner)).collect();
    const active = deals.filter((d) => !d.harvested);
    const atRisk = active.filter((d) => d.expiresAt - Date.now() <= 3 * DAY);
    const atRiskUsd = atRisk.reduce((s, d) => s + (d.valueUsd * d.remainingPct) / 100, 0);
    const body = [
      "🐈‍⬛ Grey Cat Deals Ledger — weekly digest",
      ...active.map((d) => {
        const dl = Math.ceil((d.expiresAt - Date.now()) / DAY);
        return `${dl <= 3 ? "🔴" : dl <= 10 ? "🟠" : "🟢"} ${d.provider}: $${((d.valueUsd * d.remainingPct) / 100).toFixed(2)} left, ${dl}d`;
      }),
    ].join("\n");
    await ctx.db.insert("digests", {
      owner, weekOf: new Date().toISOString().slice(0, 10), body, atRiskUsd, createdAt: Date.now(),
    });
    return { atRiskUsd, count: atRisk.length };
  },
});
