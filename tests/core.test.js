import test from "node:test";
import assert from "node:assert/strict";
import { parseTripRoute, buildRouteHash, DEFAULT_TRIP_SLUG } from "../src/lib/router.js";
import { computeExpenseSettlement, toHomeCurrencyMyr } from "../src/lib/settlement.js";

test("router: parses /trip/:slug cleanly", () => {
  assert.deepEqual(parseTripRoute("/trip/chongqing-2026-nov", ""), {
    slug: "chongqing-2026-nov",
    tab: null,
    source: "path"
  });
  assert.deepEqual(parseTripRoute("/chongqing2026NOV/trip/tokyo-2027", "#ledger"), {
    slug: "tokyo-2027",
    tab: "ledger",
    source: "path"
  });
});

test("router: parses hash route #/trip/:slug/:tab and falls back to default slug", () => {
  assert.deepEqual(parseTripRoute("/", "#/trip/kyoto-autumn/itinerary"), {
    slug: "kyoto-autumn",
    tab: "itinerary",
    source: "hash"
  });
  assert.deepEqual(parseTripRoute("/", "#ledger"), {
    slug: DEFAULT_TRIP_SLUG,
    tab: "ledger",
    source: "default"
  });
  assert.deepEqual(parseTripRoute("/", ""), {
    slug: DEFAULT_TRIP_SLUG,
    tab: null,
    source: "default"
  });
  assert.equal(buildRouteHash("chongqing-2026-nov", "ledger"), "#/trip/chongqing-2026-nov/ledger");
});

test("settlement: converts multi-currency accurately", () => {
  assert.equal(toHomeCurrencyMyr(100, "MYR", 1.59), 100);
  assert.ok(Math.abs(toHomeCurrencyMyr(159, "CNY", 1.59) - 100) < 0.001);
  assert.ok(toHomeCurrencyMyr(10, "USD", 1.59) > 40);
});

test("settlement: computes personal share, group total, pool deduction, and Who Owes Whom transfers", () => {
  const members = [
    { id: "m1", name: "Knee", display_name_en: "Knee" },
    { id: "m2", name: "爸爸", display_name_en: "Dad" },
    { id: "m3", name: "妈妈", display_name_en: "Mom" }
  ];

  const entries = [
    // m1 paid RM 300 out-of-pocket split among all 3 (RM 100 each)
    {
      id: "e1",
      amount: 300,
      currency: "MYR",
      paidBy: "m1",
      splitAmong: ["m1", "m2", "m3"],
      usePool: false
    },
    // m2 paid CNY 159 (= RM 100 at rate 1.59) out-of-pocket split between m2 and m3 (RM 50 each)
    {
      id: "e2",
      amount: 159,
      currency: "CNY",
      paidBy: "m2",
      splitAmong: ["m2", "m3"],
      usePool: false
    },
    // Public pool spent CNY 477 (= RM 300) split among all 3 (RM 100 each, no personal debt)
    {
      id: "e3",
      amount: 477,
      currency: "CNY",
      paidBy: "m1",
      splitAmong: ["m1", "m2", "m3"],
      usePool: true
    }
  ];

  const res = computeExpenseSettlement({
    entries,
    members,
    exchangeRate: 1.59
  });

  // Group combined: 300 + 100 + 300 = RM 700
  assert.ok(Math.abs(res.groupCombinedMyr - 700) < 0.01);
  assert.ok(Math.abs(res.poolSpentCny - 477) < 0.01);

  // Personal shares (true cost incl. pool):
  // m1: 100 (e1) + 0 (e2) + 100 (e3) = 200
  // m2: 100 (e1) + 50 (e2) + 100 (e3) = 250
  // m3: 100 (e1) + 50 (e2) + 100 (e3) = 250
  assert.ok(Math.abs(res.statsById.get("m1").personalShareMyr - 200) < 0.01);
  assert.ok(Math.abs(res.statsById.get("m2").personalShareMyr - 250) < 0.01);
  assert.ok(Math.abs(res.statsById.get("m3").personalShareMyr - 250) < 0.01);

  // Out-of-pocket net balances:
  // m1 paid 300, share 100 => +200
  // m2 paid 100, share 150 => -50
  // m3 paid 0, share 150   => -150
  assert.equal(res.statsById.get("m1").netBalanceMyr, 200);
  assert.equal(res.statsById.get("m2").netBalanceMyr, -50);
  assert.equal(res.statsById.get("m3").netBalanceMyr, -150);

  // Transfers: m3 -> m1 RM 150, m2 -> m1 RM 50 (total RM 200)
  assert.equal(res.transfers.length, 2);
  const totalTransferred = res.transfers.reduce((acc, t) => acc + t.amountMyr, 0);
  assert.equal(totalTransferred, 200);
  assert.equal(res.transfers[0].fromId, "m3");
  assert.equal(res.transfers[0].toId, "m1");
  assert.equal(res.transfers[0].amountMyr, 150);
  assert.equal(res.transfers[1].fromId, "m2");
  assert.equal(res.transfers[1].toId, "m1");
  assert.equal(res.transfers[1].amountMyr, 50);
});
