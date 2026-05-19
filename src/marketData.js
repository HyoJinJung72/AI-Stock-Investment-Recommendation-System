"use strict";

const VALID_RANGES = new Set(["1d", "5d", "1mo", "3mo", "6mo", "1y", "2y", "5y"]);
const VALID_INTERVALS = new Set(["1d", "5m", "1m"]);

function normalizeSymbol(symbol, market) {
  const clean = String(symbol || "").trim().toUpperCase().replace(/\s+/g, "");
  const selectedMarket = String(market || "US").toUpperCase();

  if (!clean) {
    throw new Error("Symbol is required.");
  }

  if (selectedMarket === "KRX" || selectedMarket === "KR") {
    if (clean.endsWith(".KS") || clean.endsWith(".KQ")) return clean;
    return `${clean}.KS`;
  }

  if (selectedMarket === "KOSDAQ") {
    if (clean.endsWith(".KS") || clean.endsWith(".KQ")) return clean;
    return `${clean}.KQ`;
  }

  return clean;
}

function normalizeInterval(interval) {
  return VALID_INTERVALS.has(interval) ? interval : "1d";
}

function normalizeRange(range, interval = "1d") {
  const selected = VALID_RANGES.has(range) ? range : "1y";
  const selectedInterval = normalizeInterval(interval);

  if (selectedInterval === "1m") {
    return selected === "5d" ? "5d" : "1d";
  }

  if (selectedInterval === "5m") {
    if (selected === "1d" || selected === "5d" || selected === "1mo") return selected;
    return "5d";
  }

  if (selected === "1d" || selected === "5d" || selected === "1mo") return "3mo";
  return selected;
}

function toQuoteRows(result, interval = "1d") {
  const timestamps = result.timestamp || [];
  const quote = result.indicators?.quote?.[0] || {};
  const adjClose = result.indicators?.adjclose?.[0]?.adjclose || [];
  const rows = [];

  for (let index = 0; index < timestamps.length; index += 1) {
    const close = Number(adjClose[index] ?? quote.close?.[index]);
    const date = new Date(timestamps[index] * 1000);
    const iso = date.toISOString();
    const row = {
      date: interval === "1d" ? iso.slice(0, 10) : iso.slice(0, 16).replace("T", " "),
      open: Number(quote.open?.[index]),
      high: Number(quote.high?.[index]),
      low: Number(quote.low?.[index]),
      close,
      volume: Number(quote.volume?.[index] || 0)
    };

    if (
      Number.isFinite(row.open) &&
      Number.isFinite(row.high) &&
      Number.isFinite(row.low) &&
      Number.isFinite(row.close)
    ) {
      rows.push(row);
    }
  }

  return rows;
}

async function fetchYahooChart(symbol, range, interval = "1d") {
  const normalizedInterval = normalizeInterval(interval);
  const normalizedRange = normalizeRange(range, normalizedInterval);
  const url = new URL(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}`);
  url.searchParams.set("range", normalizedRange);
  url.searchParams.set("interval", normalizedInterval);
  url.searchParams.set("includePrePost", "false");
  url.searchParams.set("events", "div,splits");

  const response = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 FinancialAIAdvisor/0.1",
      Accept: "application/json"
    }
  });

  if (!response.ok) {
    throw new Error(`Yahoo Finance returned ${response.status}.`);
  }

  const payload = await response.json();
  const error = payload.chart?.error;
  if (error) {
    throw new Error(error.description || error.code || "Yahoo Finance chart error.");
  }

  const result = payload.chart?.result?.[0];
  if (!result) {
    throw new Error("Yahoo Finance did not return chart data.");
  }

  const quotes = toQuoteRows(result, normalizedInterval);
  if (quotes.length < 50) {
    throw new Error("Not enough chart rows for a useful analysis.");
  }

  const meta = result.meta || {};
  return {
    quotes,
    meta: {
      currency: meta.currency || "",
      exchangeName: meta.exchangeName || "",
      instrumentType: meta.instrumentType || "",
      regularMarketPrice: meta.regularMarketPrice ?? null,
      previousClose: meta.previousClose ?? null,
      timezone: meta.timezone || "",
      interval: normalizedInterval,
      range: normalizedRange,
      dataGranularity: meta.dataGranularity || normalizedInterval
    },
    interval: normalizedInterval,
    range: normalizedRange
  };
}

function seededRandom(seed) {
  let state = 0;
  for (let index = 0; index < seed.length; index += 1) {
    state = (state * 31 + seed.charCodeAt(index)) >>> 0;
  }
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function buildDemoSeries(symbol, days = 260, interval = "1d") {
  const rand = seededRandom(symbol);
  const rows = [];
  const now = new Date();
  const base = 70 + rand() * 120;
  let price = base;
  let volume = 800000 + Math.round(rand() * 1400000);
  const isIntraday = interval === "1m" || interval === "5m";
  const stepMinutes = interval === "1m" ? 1 : 5;

  for (let index = days - 1; index >= 0; index -= 1) {
    const date = new Date(now);
    if (isIntraday) {
      date.setMinutes(now.getMinutes() - index * stepMinutes);
    } else {
      date.setDate(now.getDate() - index);
      const weekday = date.getDay();
      if (weekday === 0 || weekday === 6) continue;
    }

    const cycle = Math.sin((days - index) / 18) * 0.012;
    const drift = 0.0008 + (rand() - 0.48) * 0.012 + cycle;
    const open = price * (1 + (rand() - 0.5) * 0.01);
    price = Math.max(5, price * (1 + drift));
    const high = Math.max(open, price) * (1 + rand() * 0.018);
    const low = Math.min(open, price) * (1 - rand() * 0.018);
    volume = Math.max(10000, Math.round(volume * (0.92 + rand() * 0.18)));

    rows.push({
      date: isIntraday ? date.toISOString().slice(0, 16).replace("T", " ") : date.toISOString().slice(0, 10),
      open: round(open),
      high: round(high),
      low: round(low),
      close: round(price),
      volume
    });
  }

  return rows.slice(-days);
}

function round(value) {
  return Math.round(value * 100) / 100;
}

async function loadMarketData({ symbol, market, range, interval = "1d" }) {
  const normalized = normalizeSymbol(symbol, market);
  const normalizedInterval = normalizeInterval(interval);
  const warnings = [];

  try {
    const yahoo = await fetchYahooChart(normalized, range, normalizedInterval);
    return {
      symbol: normalized,
      source: "yahoo",
      interval: yahoo.interval,
      range: yahoo.range,
      quotes: yahoo.quotes,
      meta: yahoo.meta,
      warnings
    };
  } catch (error) {
    warnings.push(`실시간 데이터 조회 실패: ${error.message}`);
    warnings.push("현재 결과는 네트워크 실패 시 생성되는 데모 데이터 기준입니다.");
    return {
      symbol: normalized,
      source: "demo",
      interval: normalizedInterval,
      range: normalizeRange(range, normalizedInterval),
      quotes: buildDemoSeries(normalized, normalizedInterval === "1d" ? 260 : 390, normalizedInterval),
      meta: {
        currency: market === "US" ? "USD" : "KRW",
        exchangeName: "DEMO",
        instrumentType: "EQUITY",
        regularMarketPrice: null,
        previousClose: null,
        timezone: "",
        interval: normalizedInterval,
        range: normalizeRange(range, normalizedInterval),
        dataGranularity: normalizedInterval
      },
      warnings
    };
  }
}

async function loadUsdKrwRate() {
  const fallbackRate = 1350;

  try {
    const yahoo = await fetchYahooChart("USDKRW=X", "5d", "1d");
    const latest = yahoo.quotes.at(-1)?.close;
    if (!Number.isFinite(latest) || latest <= 0) {
      throw new Error("FX quote was empty.");
    }

    return {
      pair: "USDKRW",
      rate: round(latest),
      source: "yahoo",
      note: "1 USD 기준 KRW 환율입니다."
    };
  } catch (error) {
    return {
      pair: "USDKRW",
      rate: fallbackRate,
      source: "fallback",
      note: `환율 조회 실패로 예비 환율 ${fallbackRate}원을 사용합니다. ${error.message}`
    };
  }
}

module.exports = {
  normalizeSymbol,
  normalizeRange,
  normalizeInterval,
  loadMarketData,
  loadUsdKrwRate,
  buildDemoSeries
};
