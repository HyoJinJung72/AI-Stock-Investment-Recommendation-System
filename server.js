"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { URL } = require("node:url");

const { loadMarketData, loadUsdKrwRate } = require("./src/marketData");
const { loadMarketContext } = require("./src/fundamentals");
const { resolveSymbol, searchSymbols } = require("./src/symbolDirectory");
const { analyzeIndicators } = require("./src/indicators");
const { buildDecision } = require("./src/decisionEngine");
const { maybeEnhanceWithOpenAI } = require("./src/aiAdvisor");

const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || "0.0.0.0";
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".ico": "image/x-icon",
  ".svg": "image/svg+xml"
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(body);
}

function sendFile(res, filePath) {
  const normalized = path.normalize(filePath);
  if (!normalized.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(normalized, (error, content) => {
    if (error) {
      res.writeHead(error.code === "ENOENT" ? 404 : 500, {
        "Content-Type": "text/plain; charset=utf-8"
      });
      res.end(error.code === "ENOENT" ? "Not found" : "Internal server error");
      return;
    }

    const ext = path.extname(normalized);
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
      "Cache-Control": "no-cache"
    });
    res.end(content);
  });
}

async function handleAnalyze(req, res, url) {
  const rawSymbol = url.searchParams.get("symbol") || "";
  const market = url.searchParams.get("market") || "US";
  const range = url.searchParams.get("range") || "1y";
  const interval = url.searchParams.get("interval") || "1d";

  if (!rawSymbol.trim()) {
    sendJson(res, 400, { error: "종목 코드를 입력하세요." });
    return;
  }

  try {
    const resolved = await resolveSymbol(rawSymbol, market);
    const [marketData, fx] = await Promise.all([
      loadMarketData({ symbol: resolved.symbol, market: resolved.market || market, range, interval }),
      loadUsdKrwRate()
    ]);
    const context = await loadMarketContext({ symbol: marketData.symbol, market: resolved.market || market });
    const analysis = analyzeIndicators(marketData.quotes);
    const decision = buildDecision({
      symbol: marketData.symbol,
      requestedSymbol: rawSymbol,
      market: resolved.market || market,
      range,
      meta: marketData.meta,
      source: marketData.source,
      warnings: marketData.warnings,
      analysis
    });
    const ai = await maybeEnhanceWithOpenAI({ marketData, analysis, decision });

    sendJson(res, 200, {
      generatedAt: new Date().toISOString(),
      symbol: marketData.symbol,
      requestedSymbol: rawSymbol,
      market: resolved.market || market,
      profile: {
        ...resolved,
        symbol: marketData.symbol,
        displayName: resolved.displayName || resolved.officialName || marketData.symbol
      },
      range: marketData.range,
      interval: marketData.interval,
      source: marketData.source,
      meta: marketData.meta,
      fx,
      context,
      warnings: marketData.warnings,
      quotes: marketData.quotes,
      analysis,
      decision,
      ai
    });
  } catch (error) {
    sendJson(res, 500, {
      error: "분석 중 오류가 발생했습니다.",
      detail: error.message
    });
  }
}

async function handleSearch(req, res, url) {
  const query = url.searchParams.get("q") || "";
  if (!query.trim()) {
    sendJson(res, 200, { query, results: [] });
    return;
  }

  try {
    const results = await searchSymbols(query, 10);
    sendJson(res, 200, { query, results });
  } catch (error) {
    sendJson(res, 500, {
      error: "검색 중 오류가 발생했습니다.",
      detail: error.message
    });
  }
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  if (url.pathname === "/api/health") {
    sendJson(res, 200, { ok: true, time: new Date().toISOString() });
    return;
  }

  if (url.pathname === "/api/analyze") {
    handleAnalyze(req, res, url);
    return;
  }

  if (url.pathname === "/api/search") {
    handleSearch(req, res, url);
    return;
  }

  const requestedPath = url.pathname === "/" ? "/index.html" : url.pathname;
  sendFile(res, path.join(PUBLIC_DIR, decodeURIComponent(requestedPath)));
});

server.listen(PORT, HOST, () => {
  const displayHost = HOST === "0.0.0.0" ? "localhost" : HOST;
  console.log(`Financial AI Advisor running at http://${displayHost}:${PORT}`);
});

function shutdown(signal) {
  console.log(`${signal} received. Closing Financial AI Advisor server...`);
  server.close(() => {
    process.exit(0);
  });
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
