"use strict";

const SYMBOL_DIRECTORY = [
  {
    symbol: "CRWD",
    market: "US",
    officialName: "CrowdStrike Holdings, Inc.",
    englishName: "CrowdStrike",
    koreanName: "크라우드스트라이크",
    aliases: ["crowdstrike holdings", "crowd strike", "크라우드 스트라이크"]
  },
  {
    symbol: "NVDA",
    market: "US",
    officialName: "NVIDIA Corporation",
    englishName: "NVIDIA",
    koreanName: "엔비디아",
    aliases: ["nvi", "nvidia corporation"]
  },
  {
    symbol: "AAPL",
    market: "US",
    officialName: "Apple Inc.",
    englishName: "Apple",
    koreanName: "애플",
    aliases: ["apple inc", "아이폰"]
  },
  {
    symbol: "MSFT",
    market: "US",
    officialName: "Microsoft Corporation",
    englishName: "Microsoft",
    koreanName: "마이크로소프트",
    aliases: ["ms", "microsoft corp"]
  },
  {
    symbol: "TSLA",
    market: "US",
    officialName: "Tesla, Inc.",
    englishName: "Tesla",
    koreanName: "테슬라",
    aliases: ["tesla motors"]
  },
  {
    symbol: "AMZN",
    market: "US",
    officialName: "Amazon.com, Inc.",
    englishName: "Amazon",
    koreanName: "아마존",
    aliases: ["amazon.com"]
  },
  {
    symbol: "GOOGL",
    market: "US",
    officialName: "Alphabet Inc.",
    englishName: "Alphabet",
    koreanName: "알파벳",
    aliases: ["google", "구글"]
  },
  {
    symbol: "META",
    market: "US",
    officialName: "Meta Platforms, Inc.",
    englishName: "Meta Platforms",
    koreanName: "메타",
    aliases: ["facebook", "페이스북"]
  },
  {
    symbol: "AMD",
    market: "US",
    officialName: "Advanced Micro Devices, Inc.",
    englishName: "Advanced Micro Devices",
    koreanName: "AMD",
    aliases: ["에이엠디"]
  },
  {
    symbol: "AVGO",
    market: "US",
    officialName: "Broadcom Inc.",
    englishName: "Broadcom",
    koreanName: "브로드컴",
    aliases: []
  },
  {
    symbol: "005930",
    market: "KRX",
    officialName: "Samsung Electronics Co., Ltd.",
    englishName: "Samsung Electronics",
    koreanName: "삼성전자",
    aliases: ["삼전", "samsung"]
  },
  {
    symbol: "000660",
    market: "KRX",
    officialName: "SK hynix Inc.",
    englishName: "SK hynix",
    koreanName: "SK하이닉스",
    aliases: ["하이닉스"]
  },
  {
    symbol: "035420",
    market: "KRX",
    officialName: "NAVER Corporation",
    englishName: "NAVER",
    koreanName: "네이버",
    aliases: []
  },
  {
    symbol: "035720",
    market: "KOSDAQ",
    officialName: "Kakao Corp.",
    englishName: "Kakao",
    koreanName: "카카오",
    aliases: []
  },
  {
    symbol: "005380",
    market: "KRX",
    officialName: "Hyundai Motor Company",
    englishName: "Hyundai Motor",
    koreanName: "현대차",
    aliases: ["현대자동차"]
  },
  {
    symbol: "373220",
    market: "KRX",
    officialName: "LG Energy Solution, Ltd.",
    englishName: "LG Energy Solution",
    koreanName: "LG에너지솔루션",
    aliases: ["엘지에너지솔루션"]
  },
  {
    symbol: "068270",
    market: "KRX",
    officialName: "Celltrion, Inc.",
    englishName: "Celltrion",
    koreanName: "셀트리온",
    aliases: []
  },
  {
    symbol: "005490",
    market: "KRX",
    officialName: "POSCO Holdings Inc.",
    englishName: "POSCO Holdings",
    koreanName: "POSCO홀딩스",
    aliases: ["포스코홀딩스", "posco"]
  }
];

function normalizeSearch(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[.,()[\]{}]/g, "")
    .replace(/[\s._\-\\/]/g, "");
}

function isSubsequence(query, target) {
  let cursor = 0;
  for (const char of target) {
    if (char === query[cursor]) cursor += 1;
    if (cursor === query.length) return true;
  }
  return false;
}

function searchableFields(item) {
  return [
    item.symbol,
    item.officialName,
    item.englishName,
    item.koreanName,
    ...(item.aliases || [])
  ].filter(Boolean);
}

function scoreDirectoryItem(item, query) {
  const normalizedQuery = normalizeSearch(query);
  if (!normalizedQuery) return 0;

  let best = 0;
  for (const field of searchableFields(item).map(normalizeSearch)) {
    if (field === normalizedQuery) best = Math.max(best, 120);
    else if (field.startsWith(normalizedQuery)) best = Math.max(best, 95);
    else if (field.includes(normalizedQuery)) best = Math.max(best, 70);
    else if (normalizedQuery.length >= 2 && isSubsequence(normalizedQuery, field)) best = Math.max(best, 40);
  }
  return best;
}

function directoryItemToSuggestion(item, score = 0) {
  return {
    symbol: item.symbol,
    market: item.market,
    officialName: item.officialName,
    englishName: item.englishName,
    koreanName: item.koreanName,
    displayName: item.officialName || item.englishName || item.koreanName || item.symbol,
    subtitle: [item.koreanName, item.englishName].filter(Boolean).join(" / "),
    source: "local",
    score
  };
}

function searchLocalSymbols(query, limit = 10) {
  return SYMBOL_DIRECTORY
    .map((item) => ({ item, score: scoreDirectoryItem(item, query) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.item.symbol.localeCompare(b.item.symbol))
    .slice(0, limit)
    .map((entry) => directoryItemToSuggestion(entry.item, entry.score));
}

function findLocalSymbol(query) {
  const normalized = normalizeSearch(query);
  if (!normalized) return null;

  const exact = SYMBOL_DIRECTORY.find((item) => {
    return searchableFields(item).some((field) => normalizeSearch(field) === normalized);
  });
  if (exact) return directoryItemToSuggestion(exact, 120);

  return searchLocalSymbols(query, 1)[0] || null;
}

function inferMarketFromYahoo(quote) {
  const symbol = String(quote.symbol || "");
  const exchange = String(quote.exchange || quote.exchDisp || "").toUpperCase();
  if (symbol.endsWith(".KQ") || exchange.includes("KOSDAQ")) return "KOSDAQ";
  if (symbol.endsWith(".KS") || exchange.includes("KSE") || exchange.includes("KRX")) return "KRX";
  return "US";
}

function cleanYahooSymbol(symbol, market) {
  if (market === "KRX" || market === "KOSDAQ") return String(symbol).replace(/\.(KS|KQ)$/i, "");
  return String(symbol || "").toUpperCase();
}

function yahooQuoteToSuggestion(quote) {
  const market = inferMarketFromYahoo(quote);
  const symbol = cleanYahooSymbol(quote.symbol, market);
  const officialName = quote.longname || quote.shortname || symbol;
  return {
    symbol,
    market,
    officialName,
    englishName: officialName,
    koreanName: "",
    displayName: officialName,
    subtitle: [quote.exchange, quote.quoteType].filter(Boolean).join(" / "),
    source: "yahoo",
    score: 30
  };
}

async function searchYahooSymbols(query, limit = 8) {
  if (!query || String(query).trim().length < 2) return [];
  const url = new URL("https://query2.finance.yahoo.com/v1/finance/search");
  url.searchParams.set("q", query);
  url.searchParams.set("quotesCount", String(limit));
  url.searchParams.set("newsCount", "0");

  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 FinancialAIAdvisor/0.1",
        Accept: "application/json"
      }
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    return (payload.quotes || [])
      .filter((quote) => quote.symbol && ["EQUITY", "ETF"].includes(quote.quoteType || "EQUITY"))
      .map(yahooQuoteToSuggestion);
  } catch {
    return [];
  }
}

function mergeSuggestions(items, limit = 10) {
  const seen = new Set();
  const merged = [];
  for (const item of items) {
    const key = `${item.symbol}:${item.market}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
    if (merged.length >= limit) break;
  }
  return merged;
}

async function searchSymbols(query, limit = 10) {
  const local = searchLocalSymbols(query, limit);
  const yahoo = await searchYahooSymbols(query, limit);
  return mergeSuggestions([...local, ...yahoo], limit);
}

async function resolveSymbol(input, market = "US") {
  const local = findLocalSymbol(input);
  if (local) return local;

  const yahoo = await searchYahooSymbols(input, 1);
  if (yahoo[0]) return yahoo[0];

  const raw = String(input || "").trim().toUpperCase().replace(/\s+/g, "");
  return {
    symbol: raw,
    market,
    officialName: raw,
    englishName: raw,
    koreanName: "",
    displayName: raw,
    subtitle: market,
    source: "raw",
    score: 0
  };
}

module.exports = {
  SYMBOL_DIRECTORY,
  searchSymbols,
  resolveSymbol,
  findLocalSymbol
};
