"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { analyzeIndicators } = require("../src/indicators");
const { buildDecision } = require("../src/decisionEngine");

function buildUptrendQuotes() {
  const rows = [];
  let close = 100;
  for (let index = 0; index < 260; index += 1) {
    close *= 1 + (index % 9 === 0 ? -0.003 : 0.004);
    rows.push({
      date: new Date(2025, 0, index + 1).toISOString().slice(0, 10),
      open: close * 0.995,
      high: close * 1.012,
      low: close * 0.99,
      close,
      volume: 1000000 + index * 2500
    });
  }
  return rows;
}

test("decision engine returns a recommendation and categories", () => {
  const analysis = analyzeIndicators(buildUptrendQuotes());
  const decision = buildDecision({
    symbol: "TEST",
    requestedSymbol: "TEST",
    market: "US",
    range: "1y",
    meta: {},
    source: "demo",
    warnings: [],
    analysis
  });

  assert.ok(["적극 매수", "매수", "보류", "매도", "적극 매도"].includes(decision.recommendation));
  assert.equal(decision.categories[0].id, "personal");
  assert.ok(decision.lenses.length >= 4);
});
