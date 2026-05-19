"use strict";

function summarizeText(text, maxLength = 220) {
  if (!text) return "";
  const clean = String(text).replace(/\s+/g, " ").trim();
  if (clean.length <= maxLength) return clean;
  return `${clean.slice(0, maxLength - 1)}...`;
}

function yahooQuoteSymbol(symbol) {
  return encodeURIComponent(String(symbol || "").trim().toUpperCase());
}

function buildNewsReferences(symbol) {
  const encoded = yahooQuoteSymbol(symbol);
  return [
    {
      label: "Yahoo Finance 뉴스",
      url: `https://finance.yahoo.com/quote/${encoded}/news`
    },
    {
      label: "Google News 검색",
      url: `https://news.google.com/search?q=${encodeURIComponent(`${symbol} stock news`)}`
    }
  ];
}

function buildFundamentalReferences(symbol) {
  const encoded = yahooQuoteSymbol(symbol);
  return [
    {
      label: "Yahoo Finance 재무제표",
      url: `https://finance.yahoo.com/quote/${encoded}/financials`
    },
    {
      label: "Yahoo Finance 분석",
      url: `https://finance.yahoo.com/quote/${encoded}/analysis`
    },
    {
      label: "Yahoo Finance 통계",
      url: `https://finance.yahoo.com/quote/${encoded}/key-statistics`
    }
  ];
}

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 FinancialAIAdvisor/0.1",
      Accept: "application/json"
    }
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  return response.json();
}

function normalizeNewsItem(item) {
  return {
    title: item.title || "제목 없음",
    publisher: item.publisher || item.providerPublishTime ? item.publisher || "" : "",
    link: item.link || "",
    publishedAt: item.providerPublishTime
      ? new Date(item.providerPublishTime * 1000).toISOString()
      : null,
    summary: summarizeText(item.summary || item.title || "")
  };
}

async function loadNews(symbol) {
  const url = new URL("https://query2.finance.yahoo.com/v1/finance/search");
  url.searchParams.set("q", symbol);
  url.searchParams.set("quotesCount", "0");
  url.searchParams.set("newsCount", "8");
  url.searchParams.set("enableFuzzyQuery", "false");

  try {
    const payload = await fetchJson(url);
    const news = (payload.news || []).slice(0, 6).map(normalizeNewsItem);
    return {
      source: "yahoo",
      items: news,
      references: buildNewsReferences(symbol),
      summary: news.length
        ? `최근 관련 뉴스 ${news.length}건을 가져왔습니다. 제목과 출처를 중심으로 확인하세요.`
        : "관련 뉴스를 찾지 못했습니다."
    };
  } catch (error) {
    return {
      source: "unavailable",
      items: [],
      references: buildNewsReferences(symbol),
      summary: `뉴스 조회 실패: ${error.message}`
    };
  }
}

function pickNumber(value) {
  if (value && typeof value === "object" && Number.isFinite(value.raw)) return value.raw;
  if (Number.isFinite(value)) return value;
  return null;
}

function pickFmt(value) {
  if (value && typeof value === "object" && value.fmt) return value.fmt;
  const raw = pickNumber(value);
  return raw === null ? null : String(raw);
}

function formatLargeNumber(value) {
  if (!Number.isFinite(value)) return null;
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000_000) return `${(value / 1_000_000_000_000).toFixed(2)}T`;
  if (abs >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  return String(value);
}

async function loadQuoteFallback(symbol) {
  const urls = [
    new URL("https://query1.finance.yahoo.com/v7/finance/quote"),
    new URL("https://query2.finance.yahoo.com/v7/finance/quote")
  ];
  let payload = null;
  let lastError = null;

  for (const url of urls) {
    url.searchParams.set("symbols", symbol);
    try {
      payload = await fetchJson(url);
      break;
    } catch (error) {
      lastError = error;
    }
  }

  if (!payload) throw lastError || new Error("quote endpoint failed");
  const quote = payload.quoteResponse?.result?.[0];
  if (!quote) throw new Error("empty quote");

  const metrics = [
    { label: "시가총액", value: formatLargeNumber(quote.marketCap) },
    { label: "PER", value: Number.isFinite(quote.trailingPE) ? quote.trailingPE.toFixed(2) : null },
    { label: "Forward PER", value: Number.isFinite(quote.forwardPE) ? quote.forwardPE.toFixed(2) : null },
    { label: "EPS", value: Number.isFinite(quote.epsTrailingTwelveMonths) ? quote.epsTrailingTwelveMonths.toFixed(2) : null },
    { label: "Forward EPS", value: Number.isFinite(quote.epsForward) ? quote.epsForward.toFixed(2) : null },
    { label: "배당수익률", value: Number.isFinite(quote.trailingAnnualDividendYield) ? `${(quote.trailingAnnualDividendYield * 100).toFixed(2)}%` : null },
    { label: "다음 실적일", value: quote.earningsTimestamp ? new Date(quote.earningsTimestamp * 1000).toISOString().slice(0, 10) : null },
    { label: "52주 범위", value: quote.fiftyTwoWeekRange || null }
  ].filter((item) => item.value !== null && item.value !== undefined);

  return {
    source: "yahoo-quote",
    metrics,
    references: buildFundamentalReferences(symbol),
    summary: metrics.length
      ? "Yahoo quote 데이터에서 가져온 기본 밸류에이션·EPS 지표입니다."
      : "표시할 실적 지표가 부족합니다."
  };
}

async function loadFundamentals(symbol) {
  const modules = [
    "summaryDetail",
    "financialData",
    "defaultKeyStatistics",
    "earnings",
    "earningsTrend",
    "price"
  ].join(",");
  const url = new URL(`https://query1.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(symbol)}`);
  url.searchParams.set("modules", modules);

  try {
    const payload = await fetchJson(url);
    const result = payload.quoteSummary?.result?.[0];
    if (!result) throw new Error("empty quoteSummary");

    const financial = result.financialData || {};
    const stats = result.defaultKeyStatistics || {};
    const summary = result.summaryDetail || {};
    const price = result.price || {};
    const earningsChart = result.earnings?.earningsChart || {};
    const trend = result.earningsTrend?.trend?.[0] || {};

    const metrics = [
      { label: "시가총액", value: pickFmt(price.marketCap || summary.marketCap) },
      { label: "PER", value: pickFmt(summary.trailingPE || stats.trailingPE) },
      { label: "Forward PER", value: pickFmt(summary.forwardPE || stats.forwardPE) },
      { label: "ROE", value: pickFmt(financial.returnOnEquity) },
      { label: "매출 성장률", value: pickFmt(financial.revenueGrowth) },
      { label: "영업이익률", value: pickFmt(financial.operatingMargins) },
      { label: "부채비율", value: pickFmt(financial.debtToEquity) },
      { label: "다음 실적일", value: earningsChart.earningsDate?.[0]?.fmt || null },
      { label: "EPS 추정", value: pickFmt(trend.earningsEstimate?.avg) },
      { label: "매출 추정", value: pickFmt(trend.revenueEstimate?.avg) }
    ].filter((item) => item.value !== null && item.value !== undefined);

    return {
      source: "yahoo",
      metrics,
      references: buildFundamentalReferences(symbol),
      summary: metrics.length
        ? "Yahoo Finance에서 가져온 밸류에이션·실적 관련 보조 지표입니다."
        : "표시할 실적 지표가 부족합니다."
    };
  } catch (error) {
    try {
      const fallback = await loadQuoteFallback(symbol);
      return {
        ...fallback,
        summary: `${fallback.summary} 상세 실적 모듈 조회는 실패했습니다: ${error.message}`
      };
    } catch (fallbackError) {
      return {
        source: "unavailable",
        metrics: [],
        references: buildFundamentalReferences(symbol),
        summary: `실적 데이터 조회 실패: ${error.message}; 기본 quote 조회 실패: ${fallbackError.message}`
      };
    }
  }
}

async function loadDisclosureSummary(symbol, market) {
  const isKorea = market === "KRX" || market === "KOSDAQ" || symbol.endsWith(".KS") || symbol.endsWith(".KQ");
  if (!isKorea) {
    return loadSecDisclosures(symbol);
  }

  return {
    source: "not-configured",
    items: [],
    references: buildKoreaDisclosureReferences(symbol),
    summary: isKorea
      ? "한국 공시는 DART Open API 키를 연결하면 사업보고서, 주요사항보고서, 잠정실적 공시를 요약할 수 있습니다. 현재 MVP는 뉴스와 실적 보조 데이터만 표시합니다."
      : "미국 공시는 SEC EDGAR 또는 데이터 벤더 API를 연결하면 10-K, 10-Q, 8-K 요약을 붙일 수 있습니다. 현재 MVP는 뉴스와 실적 보조 데이터만 표시합니다."
  };
}

function buildKoreaDisclosureReferences(symbol) {
  const clean = String(symbol || "").replace(/\.(KS|KQ)$/i, "");
  return [
    {
      label: "DART 공시 검색",
      url: `https://dart.fss.or.kr/dsab007/main.do?option=corp&textCrpNm=${encodeURIComponent(clean)}`
    },
    {
      label: "KRX KIND 공시",
      url: "https://kind.krx.co.kr/disclosure/todaydisclosure.do?method=searchTodayDisclosureMain"
    }
  ];
}

function buildSecReferences(ticker, cik = "") {
  const encodedTicker = encodeURIComponent(String(ticker || "").toUpperCase());
  const cikParam = cik ? String(Number(cik)) : encodedTicker;
  return [
    {
      label: "SEC EDGAR 회사 페이지",
      url: `https://www.sec.gov/edgar/browse/?CIK=${encodeURIComponent(cikParam)}&owner=exclude`
    },
    {
      label: "SEC 제출 검색",
      url: `https://www.sec.gov/edgar/search/#/q=${encodedTicker}`
    }
  ];
}

async function fetchSecJson(url) {
  const response = await fetch(url, {
    headers: {
      "User-Agent": "FinancialAIAdvisor/0.1 contact@example.com",
      Accept: "application/json"
    }
  });

  if (!response.ok) throw new Error(`SEC HTTP ${response.status}`);
  return response.json();
}

async function loadSecDisclosures(symbol) {
  try {
    const ticker = String(symbol).split(".")[0].toUpperCase();
    const tickers = await fetchSecJson("https://www.sec.gov/files/company_tickers_exchange.json");
    const fields = tickers.fields || [];
    const tickerIndex = fields.indexOf("ticker");
    const cikIndex = fields.indexOf("cik");
    const nameIndex = fields.indexOf("name");
    const row = (tickers.data || []).find((item) => String(item[tickerIndex]).toUpperCase() === ticker);
    if (!row) throw new Error("ticker CIK not found");

    const cik = String(row[cikIndex]).padStart(10, "0");
    const companyName = row[nameIndex] || ticker;
    const submissions = await fetchSecJson(`https://data.sec.gov/submissions/CIK${cik}.json`);
    const recent = submissions.filings?.recent || {};
    const forms = recent.form || [];
    const allowed = new Set(["10-K", "10-Q", "8-K", "20-F", "6-K"]);
    const items = [];

    for (let index = 0; index < forms.length && items.length < 6; index += 1) {
      if (!allowed.has(forms[index])) continue;
      const accession = recent.accessionNumber?.[index] || "";
      const accessionPath = accession.replaceAll("-", "");
      const documentName = recent.primaryDocument?.[index] || "";
      items.push({
        form: forms[index],
        filingDate: recent.filingDate?.[index] || "",
        reportDate: recent.reportDate?.[index] || "",
        description: `${companyName} SEC ${forms[index]} 제출`,
        link: accession && documentName
          ? `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${accessionPath}/${documentName}`
          : ""
      });
    }

    return {
      source: "sec-edgar",
      items,
      references: buildSecReferences(ticker, cik),
      summary: items.length
        ? `SEC EDGAR에서 ${companyName}의 최근 주요 공시 ${items.length}건을 가져왔습니다.`
        : "SEC EDGAR에서 표시할 주요 공시를 찾지 못했습니다."
    };
  } catch (error) {
    return {
      source: "unavailable",
      items: [],
      references: buildSecReferences(symbol),
      summary: `SEC 공시 조회 실패: ${error.message}`
    };
  }
}

async function loadMarketContext({ symbol, market }) {
  const [news, fundamentals, disclosures] = await Promise.all([
    loadNews(symbol),
    loadFundamentals(symbol),
    loadDisclosureSummary(symbol, market)
  ]);

  return {
    news,
    fundamentals,
    disclosures
  };
}

module.exports = {
  loadNews,
  loadFundamentals,
  loadDisclosureSummary,
  loadMarketContext
};
