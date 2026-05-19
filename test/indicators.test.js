"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { rsi, obv, analyzeIndicators } = require("../src/indicators");
const { buildDemoSeries } = require("../src/marketData");

test("RSI approaches 100 for a persistent uptrend", () => {
  const closes = Array.from({ length: 40 }, (_, index) => index + 1);
  const values = rsi(closes, 14);
  assert.ok(values.at(-1) > 99);
});

test("OBV increases when rising days carry volume", () => {
  const quotes = [
    { close: 10, volume: 100 },
    { close: 11, volume: 200 },
    { close: 10.5, volume: 50 },
    { close: 12, volume: 300 }
  ];
  assert.equal(obv(quotes).at(-1), 450);
});

test("analysis returns personal RSI/OBV signal fields", () => {
  const quotes = buildDemoSeries("TEST", 260);
  const analysis = analyzeIndicators(quotes);
  assert.equal(analysis.personalSignal.category, "personal");
  assert.equal(typeof analysis.personalSignal.rsiUp, "boolean");
  assert.equal(typeof analysis.personalSignal.obvUp, "boolean");
  assert.ok(analysis.series.length > 100);
});
