import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { parseWorldBankSeries, parseExchangeRate } from "../src/lib/live-data.ts";

/**
 * Tests for the live Nigeria indicators.
 *
 * The network is not available in CI, so the parsers are fed the exact shapes
 * the upstream APIs return (including their awkward corners: empty years,
 * stringified page cursors, and an "error" result object).
 */

describe("parseWorldBankSeries", () => {
  test("keeps real readings newest-first and skips empty years", () => {
    const payload = [
      { page: 1 },
      [
        { date: "2024", value: null },
        { date: "2023", value: 362_940_000_000 },
        { date: "2022", value: 477_000_000_000 },
        { date: "2021", value: null },
      ],
    ];
    const series = parseWorldBankSeries(payload);
    assert.deepEqual(series, [
      { year: 2023, value: 362_940_000_000 },
      { year: 2022, value: 477_000_000_000 },
    ]);
  });

  test("returns nothing for an error payload", () => {
    assert.deepEqual(
      parseWorldBankSeries([{ message: [{ id: "120", key: "Invalid value" }] }, null]),
      []
    );
    assert.deepEqual(parseWorldBankSeries(null), []);
  });
});

describe("parseExchangeRate", () => {
  test("reads the naira rate and its update date", () => {
    const metric = parseExchangeRate({
      result: "success",
      time_last_update_utc: "Sat, 06 Dec 2026 00:02:31 +0000",
      rates: { USD: 1, NGN: 1532.75 },
    });
    assert.ok(metric);
    assert.equal(metric.key, "fx");
    assert.equal(metric.value, "₦1,532.75");
    assert.equal(metric.hint, "per $1");
    assert.equal(metric.period, "06 Dec");
  });

  test("returns null when the call did not succeed or has no naira rate", () => {
    assert.equal(parseExchangeRate({ result: "error", rates: { NGN: 1500 } }), null);
    assert.equal(parseExchangeRate({ result: "success", rates: { USD: 1 } }), null);
    assert.equal(parseExchangeRate(null), null);
  });
});
