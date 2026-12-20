import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  deals: defineTable({
    owner: v.string(),               // user id (WorkOS subject or "demo")
    provider: v.string(),
    title: v.string(),
    kind: v.union(v.literal("credits"), v.literal("trial"), v.literal("quota")),
    valueUsd: v.number(),
    remainingPct: v.number(),
    expiresAt: v.number(),           // epoch ms
    url: v.optional(v.string()),
    trap: v.optional(v.string()),
    harvested: v.boolean(),
  }).index("by_owner_expiry", ["owner", "expiresAt"]),

  digests: defineTable({
    owner: v.string(),
    weekOf: v.string(),
    body: v.string(),
    atRiskUsd: v.number(),
    createdAt: v.number(),
  }).index("by_owner", ["owner"]),
});
