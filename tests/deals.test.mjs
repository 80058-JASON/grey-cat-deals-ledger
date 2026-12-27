import assert from "node:assert/strict";
import test from "node:test";
import { convexTest } from "convex-test";
import { api } from "../convex/_generated/api.js";
import schema from "../convex/schema.ts";

function setup() {
  return convexTest(schema, {
    "../convex/_generated/api.js": () => import("../convex/_generated/api.js"),
    "../convex/deals.ts": () => import("../convex/deals.ts"),
  });
}

test("add rejects invalid numeric fields without inserting a deal", async () => {
  const t = setup();
  const owner = "demo";
  const deal = {
    owner, provider: "Example", title: "Credits", kind: "credits",
    valueUsd: 0, remainingPct: 100, expiresAt: 0,
  };
  const invalid = {
    valueUsd: [-1, NaN, Infinity],
    remainingPct: [-1, 101, NaN],
    expiresAt: [NaN, -8_640_000_000_000_001, 8_640_000_000_000_001],
  };
  for (const [field, values] of Object.entries(invalid)) {
    for (const value of values) {
      await assert.rejects(t.mutation(api.deals.add, { ...deal, [field]: value }), new RegExp(field), `${field}=${value}`);
    }
  }
  assert.deepEqual(await t.query(api.deals.list, { owner }), []);
  const id = await t.mutation(api.deals.add, deal);
  const [{ _creationTime, ...saved }] = await t.query(api.deals.list, { owner });
  assert.deepEqual(saved, { ...deal, _id: id, harvested: false });
});

test("spend rejects negative and non-finite usage without changing the deal", async () => {
  const t = setup();
  const owner = "demo";
  const id = await t.mutation(api.deals.add, {
    owner, provider: "Example", title: "Credits", kind: "credits",
    valueUsd: 100, remainingPct: 80, expiresAt: Date.now(),
  });
  const spend = (pct) => t.mutation(api.deals.spend, { id, pct });
  const list = () => t.query(api.deals.list, { owner });
  const before = await list();
  for (const pct of [-10, NaN, Infinity, -Infinity]) {
    await assert.rejects(spend(pct), /pct/, `pct=${pct}`);
    assert.deepEqual(await list(), before);
  }
  await spend(0);
  await spend(10);
  assert.equal((await list())[0].remainingPct, 70);
});
