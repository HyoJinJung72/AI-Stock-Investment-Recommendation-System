"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { resolveSymbol, searchSymbols } = require("../src/symbolDirectory");

test("resolves Korean company name to official ticker", async () => {
  const result = await resolveSymbol("크라우드스트라이크", "US");
  assert.equal(result.symbol, "CRWD");
  assert.equal(result.displayName, "CrowdStrike Holdings, Inc.");
});

test("search supports partial English company name", async () => {
  const results = await searchSymbols("Crowd", 3);
  assert.equal(results[0].symbol, "CRWD");
});
