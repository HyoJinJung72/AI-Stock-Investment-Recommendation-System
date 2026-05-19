"use strict";

const form = document.getElementById("analyzeForm");
const symbolInput = document.getElementById("symbolInput");
const symbolSuggestions = document.getElementById("symbolSuggestions");
const marketInput = document.getElementById("marketInput");
const rangeInput = document.getElementById("rangeInput");
const intervalInput = document.getElementById("intervalInput");
const autoRefreshInput = document.getElementById("autoRefreshInput");
const refreshSecondsInput = document.getElementById("refreshSecondsInput");
const statusBar = document.getElementById("statusBar");
const recommendation = document.getElementById("recommendation");
const score = document.getElementById("score");
const summaryText = document.getElementById("summaryText");
const confidenceFill = document.getElementById("confidenceFill");
const confidenceText = document.getElementById("confidenceText");
const personalText = document.getElementById("personalText");
const rsiPill = document.getElementById("rsiPill");
const obvPill = document.getElementById("obvPill");
const metricClose = document.getElementById("metricClose");
const metricRsi = document.getElementById("metricRsi");
const metricVolume = document.getElementById("metricVolume");
const metricDrawdown = document.getElementById("metricDrawdown");
const chartCanvas = document.getElementById("chartCanvas");
const chartTooltip = document.getElementById("chartTooltip");
const chartTitle = document.getElementById("chartTitle");
const dataSource = document.getElementById("dataSource");
const chartRangeBadge = document.getElementById("chartRangeBadge");
const resetZoomButton = document.getElementById("resetZoomButton");
const panLeftButton = document.getElementById("panLeftButton");
const panRightButton = document.getElementById("panRightButton");
const categoryList = document.getElementById("categoryList");
const lensList = document.getElementById("lensList");
const aiCommentary = document.getElementById("aiCommentary");
const newsSummary = document.getElementById("newsSummary");
const newsList = document.getElementById("newsList");
const fundamentalsSummary = document.getElementById("fundamentalsSummary");
const fundamentalsList = document.getElementById("fundamentalsList");
const disclosureSummary = document.getElementById("disclosureSummary");
const disclosureList = document.getElementById("disclosureList");
const favoriteFolderSelect = document.getElementById("favoriteFolderSelect");
const addFolderButton = document.getElementById("addFolderButton");
const addFavoriteButton = document.getElementById("addFavoriteButton");
const favoriteFolders = document.getElementById("favoriteFolders");
const currencyButtons = Array.from(document.querySelectorAll(".currency-toggle button"));

const number = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 2 });
const integer = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 0 });
const FAVORITES_KEY = "financial-ai-advisor.favorites.v1";
const CURRENCY_KEY = "financial-ai-advisor.currency.v1";

const SYMBOL_CATALOG = [
  { symbol: "NVDA", market: "US", name: "NVIDIA", aliases: ["엔비디아", "nvi", "nvidia corporation"] },
  { symbol: "AAPL", market: "US", name: "Apple", aliases: ["애플", "apple inc"] },
  { symbol: "MSFT", market: "US", name: "Microsoft", aliases: ["마이크로소프트"] },
  { symbol: "TSLA", market: "US", name: "Tesla", aliases: ["테슬라"] },
  { symbol: "AMZN", market: "US", name: "Amazon", aliases: ["아마존"] },
  { symbol: "GOOGL", market: "US", name: "Alphabet", aliases: ["구글", "google"] },
  { symbol: "META", market: "US", name: "Meta Platforms", aliases: ["메타", "facebook"] },
  { symbol: "AMD", market: "US", name: "Advanced Micro Devices", aliases: ["에이엠디"] },
  { symbol: "AVGO", market: "US", name: "Broadcom", aliases: ["브로드컴"] },
  { symbol: "NFLX", market: "US", name: "Netflix", aliases: ["넷플릭스"] },
  { symbol: "005930", market: "KRX", name: "삼성전자", aliases: ["samsung electronics", "삼전"] },
  { symbol: "000660", market: "KRX", name: "SK하이닉스", aliases: ["sk hynix", "하이닉스"] },
  { symbol: "035420", market: "KRX", name: "NAVER", aliases: ["네이버"] },
  { symbol: "035720", market: "KOSDAQ", name: "카카오", aliases: ["kakao"] },
  { symbol: "005380", market: "KRX", name: "현대차", aliases: ["hyundai motor"] },
  { symbol: "373220", market: "KRX", name: "LG에너지솔루션", aliases: ["lg energy solution"] },
  { symbol: "068270", market: "KRX", name: "셀트리온", aliases: ["celltrion"] },
  { symbol: "005490", market: "KRX", name: "POSCO홀딩스", aliases: ["posco"] }
];

let latestPayload = null;
let chartState = null;
let chartWindow = null;
let favorites = loadFavorites();
let displayCurrency = localStorage.getItem(CURRENCY_KEY) || null;
let refreshTimer = null;
let isAnalyzing = false;
let searchTimer = null;
let searchSequence = 0;
let isPanningChart = false;
let panStartX = 0;
let panStartWindow = null;

function setStatus(text, type = "info") {
  statusBar.textContent = text;
  statusBar.dataset.type = type;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll("\"", "&quot;")
    .replaceAll("'", "&#039;");
}

function formatPct(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "-";
  return `${number.format(value)}%`;
}

function formatCompact(value) {
  if (!Number.isFinite(value)) return "-";
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${number.format(value / 1_000_000_000)}B`;
  if (abs >= 1_000_000) return `${number.format(value / 1_000_000)}M`;
  if (abs >= 1_000) return `${number.format(value / 1_000)}K`;
  return number.format(value);
}

function nativeCurrency(payload) {
  return payload?.meta?.currency || (payload?.market === "US" ? "USD" : "KRW");
}

function activeCurrency(payload = latestPayload) {
  return displayCurrency || nativeCurrency(payload);
}

function usdKrwRate(payload = latestPayload) {
  return Number(payload?.fx?.rate) || 1350;
}

function convertMoney(value, fromCurrency, toCurrency, fxRate) {
  if (!Number.isFinite(value)) return null;
  if (fromCurrency === toCurrency) return value;
  if (fromCurrency === "USD" && toCurrency === "KRW") return value * fxRate;
  if (fromCurrency === "KRW" && toCurrency === "USD") return value / fxRate;
  return value;
}

function formatMoney(value, currency) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "-";
  const options = currency === "KRW"
    ? { maximumFractionDigits: 0 }
    : { minimumFractionDigits: 2, maximumFractionDigits: 2 };
  return `${new Intl.NumberFormat("ko-KR", options).format(value)} ${currency}`;
}

function displayedMoney(value, payload = latestPayload) {
  const from = nativeCurrency(payload);
  const to = activeCurrency(payload);
  return formatMoney(convertMoney(value, from, to, usdKrwRate(payload)), to);
}

function recommendationClass(label) {
  if (label === "적극 매수") return "strong-buy";
  if (label === "매수") return "buy";
  if (label === "매도") return "sell";
  if (label === "적극 매도") return "strong-sell";
  if (label === "보류") return "hold";
  return "neutral";
}

function normalizeSearch(value) {
  return String(value || "").toLowerCase().replace(/[\s._\-\\/]/g, "");
}

function isSubsequence(query, target) {
  let cursor = 0;
  for (const char of target) {
    if (char === query[cursor]) cursor += 1;
    if (cursor === query.length) return true;
  }
  return false;
}

function scoreSuggestion(item, query) {
  const fields = [item.symbol, item.name, ...(item.aliases || [])].map(normalizeSearch);
  let best = 0;
  for (const field of fields) {
    if (!query) continue;
    if (field === query) best = Math.max(best, 100);
    else if (field.startsWith(query)) best = Math.max(best, 80);
    else if (field.includes(query)) best = Math.max(best, 55);
    else if (query.length >= 2 && isSubsequence(query, field)) best = Math.max(best, 35);
  }
  return best;
}

function renderSymbolSuggestions() {
  window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(fetchSymbolSuggestions, 180);
}

async function fetchSymbolSuggestions() {
  const query = normalizeSearch(symbolInput.value);
  if (!query) {
    symbolSuggestions.hidden = true;
    symbolSuggestions.innerHTML = "";
    return;
  }

  const sequence = ++searchSequence;
  let matches = [];
  try {
    const response = await fetch(`/api/search?q=${encodeURIComponent(symbolInput.value.trim())}`);
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "검색 실패");
    matches = payload.results || [];
  } catch {
    matches = SYMBOL_CATALOG
      .map((item) => ({ ...item, score: scoreSuggestion(item, query), displayName: item.officialName || item.name }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score || a.symbol.localeCompare(b.symbol))
      .slice(0, 8);
  }

  if (sequence !== searchSequence) return;

  if (!matches.length) {
    symbolSuggestions.hidden = true;
    symbolSuggestions.innerHTML = "";
    return;
  }

  symbolSuggestions.innerHTML = matches.map((item) => `
    <button type="button" data-symbol="${item.symbol}" data-market="${item.market}">
      <b>${escapeHtml(item.displayName || item.officialName || item.name || item.symbol)}</b>
      <span>${item.symbol} · ${item.market}</span>
    </button>
  `).join("");
  symbolSuggestions.hidden = false;
}

function selectSuggestion(button) {
  symbolInput.value = button.dataset.symbol;
  marketInput.value = button.dataset.market;
  symbolSuggestions.hidden = true;
  symbolSuggestions.innerHTML = "";
}

function loadFavorites() {
  const fallback = [
    {
      id: "watch",
      name: "관심 종목",
      open: true,
      items: [
        { symbol: "AAPL", market: "US", label: "AAPL" },
        { symbol: "005930", market: "KRX", label: "삼성전자" }
      ]
    },
    {
      id: "candidates",
      name: "매수 후보",
      open: true,
      items: []
    }
  ];

  try {
    const saved = JSON.parse(localStorage.getItem(FAVORITES_KEY));
    if (Array.isArray(saved) && saved.length) return saved;
  } catch {
    localStorage.removeItem(FAVORITES_KEY);
  }

  return fallback;
}

function saveFavorites() {
  localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
}

function renderFavoriteSelect() {
  favoriteFolderSelect.innerHTML = "";
  for (const folder of favorites) {
    const option = document.createElement("option");
    option.value = folder.id;
    option.textContent = folder.name;
    favoriteFolderSelect.appendChild(option);
  }
}

function renderFavorites() {
  renderFavoriteSelect();
  favoriteFolders.innerHTML = "";

  for (const folder of favorites) {
    const section = document.createElement("section");
    section.className = "favorite-folder";
    section.dataset.folderId = folder.id;

    const items = folder.items.map((item) => `
      <li>
        <button class="favorite-stock" type="button" data-symbol="${escapeHtml(item.symbol)}" data-market="${escapeHtml(item.market)}">
          <span>${escapeHtml(item.label || item.symbol)}</span>
          <small>${escapeHtml(item.symbol)} · ${escapeHtml(item.market)}</small>
        </button>
        <button class="remove-favorite" type="button" data-symbol="${escapeHtml(item.symbol)}" data-market="${escapeHtml(item.market)}" title="삭제">x</button>
      </li>
    `).join("");

    section.innerHTML = `
      <button class="folder-toggle" type="button" aria-expanded="${folder.open ? "true" : "false"}">
        <span>${folder.open ? "-" : "+"}</span>
        <b>${escapeHtml(folder.name)}</b>
        <small>${folder.items.length}</small>
      </button>
      <ul ${folder.open ? "" : "hidden"}>${items || "<li class=\"empty-folder\">비어 있음</li>"}</ul>
    `;

    favoriteFolders.appendChild(section);
  }
}

function addFolder() {
  const name = window.prompt("폴더 이름을 입력하세요.", "새 폴더");
  if (!name || !name.trim()) return;
  const id = `folder-${Date.now()}`;
  favorites.push({ id, name: name.trim(), open: true, items: [] });
  saveFavorites();
  renderFavorites();
  favoriteFolderSelect.value = id;
}

function addCurrentFavorite() {
  const symbol = (latestPayload?.profile?.symbol || latestPayload?.symbol || symbolInput.value).trim().toUpperCase();
  if (!symbol) {
    setStatus("종목 코드를 입력한 뒤 즐겨찾기에 추가하세요.", "error");
    return;
  }

  const folder = favorites.find((item) => item.id === favoriteFolderSelect.value) || favorites[0];
  const market = latestPayload?.profile?.market || latestPayload?.market || marketInput.value;
  const label = latestPayload?.profile?.displayName || latestPayload?.profile?.koreanName || symbol;
  const exists = folder.items.some((item) => item.symbol === symbol && item.market === market);
  if (!exists) {
    folder.items.push({ symbol, market, label });
    folder.open = true;
    saveFavorites();
    renderFavorites();
  }
  setStatus(`${symbol} 종목을 ${folder.name} 폴더에 담았습니다.`);
}

function removeFavorite(folderId, symbol, market) {
  const folder = favorites.find((item) => item.id === folderId);
  if (!folder) return;
  folder.items = folder.items.filter((item) => !(item.symbol === symbol && item.market === market));
  saveFavorites();
  renderFavorites();
}

function loadFavorite(symbol, market) {
  symbolInput.value = symbol;
  marketInput.value = market;
  analyzeCurrent();
}

function toggleFolder(folderId) {
  const folder = favorites.find((item) => item.id === folderId);
  if (!folder) return;
  folder.open = !folder.open;
  saveFavorites();
  renderFavorites();
}

function updateCurrencyButtons() {
  const current = activeCurrency();
  for (const button of currencyButtons) {
    button.classList.toggle("active", button.dataset.currency === current);
  }
}

function setCurrency(currency) {
  displayCurrency = currency;
  localStorage.setItem(CURRENCY_KEY, currency);
  updateCurrencyButtons();
  if (latestPayload) {
    renderSummary(latestPayload);
    drawChart(latestPayload);
  }
}

function renderSummary(payload) {
  const decision = payload.decision;
  const analysis = payload.analysis;
  const currentCurrency = activeCurrency(payload);
  const companyName = payload.profile?.displayName || payload.profile?.officialName || payload.symbol;

  recommendation.textContent = decision.recommendation;
  recommendation.className = `recommendation ${recommendationClass(decision.recommendation)}`;
  score.textContent = `${decision.score}`;
  summaryText.textContent = decision.summary;
  confidenceFill.style.width = `${decision.confidence}%`;
  confidenceText.textContent = `${decision.confidence}%`;

  personalText.textContent = analysis.personalSignal.note;
  rsiPill.textContent = `RSI ${analysis.personalSignal.rsiUp ? "상향" : "대기"}`;
  obvPill.textContent = `OBV ${analysis.personalSignal.obvUp ? "상향" : "대기"}`;
  rsiPill.classList.toggle("on", analysis.personalSignal.rsiUp);
  obvPill.classList.toggle("on", analysis.personalSignal.obvUp);

  metricClose.textContent = displayedMoney(analysis.latest.close, payload);
  metricRsi.textContent = analysis.momentum.rsi14 ?? "-";
  metricVolume.textContent = analysis.latest.volumeRatio20 ? `${analysis.latest.volumeRatio20}x` : "-";
  metricDrawdown.textContent = formatPct(analysis.risk.maxDrawdown120Pct);

  chartTitle.textContent = `${companyName} (${payload.symbol}) 가격 / RSI / OBV (${currentCurrency})`;
  dataSource.textContent = payload.source === "yahoo" ? "Yahoo Finance" : "Demo Data";
  updateCurrencyButtons();

  const fxNote = payload.fx?.source === "fallback" ? ` 환율: 예비값 ${payload.fx.rate}원 사용.` : "";
  if (payload.warnings?.length) {
    setStatus(`${payload.warnings.join(" ")}${fxNote}`);
  } else {
    setStatus(`${companyName} (${payload.symbol}) 분석 완료. 최신 기준일: ${analysis.latest.date}.${fxNote}`);
  }
}

function renderCategories(categories) {
  categoryList.innerHTML = "";
  for (const category of categories) {
    const item = document.createElement("section");
    item.className = "category-item";
    const width = Math.max(0, Math.min(100, category.score + 100) / 2);
    item.innerHTML = `
      <div class="category-head">
        <h3>${escapeHtml(category.title)}</h3>
        <span>${escapeHtml(category.recommendation)} · ${category.score}</span>
      </div>
      <div class="score-bar"><i style="width:${width}%"></i></div>
      <ul>${category.reasons.slice(0, 4).map((reason) => `<li>${escapeHtml(reason.text)}</li>`).join("")}</ul>
    `;
    categoryList.appendChild(item);
  }
}

function renderLenses(lenses) {
  lensList.innerHTML = "";
  lenses.forEach((lens, index) => {
    const item = document.createElement("section");
    item.className = "lens-item";
    item.innerHTML = `
      <button class="lens-toggle" type="button" aria-expanded="false" data-lens-index="${index}">
        <span>
          <b>${escapeHtml(lens.name)}</b>
          <small>${escapeHtml(lens.note)}</small>
        </span>
        <em>${escapeHtml(lens.stance)}</em>
      </button>
      <div class="lens-detail" hidden>
        ${(lens.details || []).map((detail) => `
          <dl>
            <dt>${escapeHtml(detail.title)}</dt>
            <dd>${escapeHtml(detail.body)}</dd>
          </dl>
        `).join("")}
      </div>
    `;
    lensList.appendChild(item);
  });
}

function renderAi(ai) {
  aiCommentary.textContent = ai?.text || "AI 코멘트를 생성하지 못했습니다.";
}

function formatNewsDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("ko-KR", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function renderReferenceLinks(references = []) {
  if (!references.length) return "";
  return `
    <div class="reference-links">
      ${references.map((item) => `
        <a href="${escapeHtml(item.url || "#")}" target="_blank" rel="noreferrer">
          ${escapeHtml(item.label || "자료 열기")}
        </a>
      `).join("")}
    </div>
  `;
}

function renderMarketContext(context) {
  const news = context?.news || {};
  const fundamentals = context?.fundamentals || {};
  const disclosures = context?.disclosures || {};

  newsSummary.textContent = news.summary || "뉴스 데이터가 없습니다.";
  newsList.innerHTML = (news.items || []).length
    ? news.items.map((item) => `
      <a href="${escapeHtml(item.link || news.references?.[0]?.url || "#")}" target="_blank" rel="noreferrer">
        <b>${escapeHtml(item.title)}</b>
        <span>${escapeHtml(item.publisher || "출처 미상")} ${formatNewsDate(item.publishedAt)}</span>
        <small>${escapeHtml(item.summary || "")}</small>
      </a>
    `).join("") + renderReferenceLinks(news.references)
    : `<p class="muted-note">표시할 뉴스가 없습니다.</p>${renderReferenceLinks(news.references)}`;

  fundamentalsSummary.textContent = fundamentals.summary || "실적 데이터가 없습니다.";
  fundamentalsList.innerHTML = (fundamentals.metrics || []).length
    ? fundamentals.metrics.map((item) => `
      <div>
        <dt>${escapeHtml(item.label)}</dt>
        <dd>${escapeHtml(item.value)}</dd>
      </div>
    `).join("") + renderReferenceLinks(fundamentals.references)
    : `<p class="muted-note">표시할 실적 지표가 없습니다.</p>${renderReferenceLinks(fundamentals.references)}`;

  disclosureSummary.textContent = disclosures.summary || "공시 요약 데이터가 없습니다.";
  disclosureList.innerHTML = (disclosures.items || []).length
    ? disclosures.items.map((item) => `
      <a href="${escapeHtml(item.link || "#")}" target="_blank" rel="noreferrer">
        <b>${escapeHtml(item.form)} · ${escapeHtml(item.filingDate || "")}</b>
        <span>${escapeHtml(item.description || "SEC EDGAR filing")}</span>
        <small>${escapeHtml(item.reportDate ? `보고 기간: ${item.reportDate}` : "")}</small>
      </a>
    `).join("") + renderReferenceLinks(disclosures.references)
    : renderReferenceLinks(disclosures.references);
}

function displaySeries(payload) {
  const from = nativeCurrency(payload);
  const to = activeCurrency(payload);
  const fxRate = usdKrwRate(payload);
  return payload.analysis.series
    .filter((row) => Number.isFinite(row.close))
    .map((row) => ({
      ...row,
      displayClose: convertMoney(row.close, from, to, fxRate),
      displayMa20: convertMoney(row.ma20, from, to, fxRate),
      displayMa50: convertMoney(row.ma50, from, to, fxRate)
    }));
}

function chartValueExtent(series, keys) {
  const values = [];
  for (const row of series) {
    for (const key of keys) {
      if (Number.isFinite(row[key])) values.push(row[key]);
    }
  }

  let min = Math.min(...values);
  let max = Math.max(...values);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const padding = (max - min) * 0.08;
  return { min: min - padding, max: max + padding };
}

function makeScale(min, max, y, h) {
  return (value) => y + h - ((value - min) / (max - min)) * h;
}

function ensureChartWindow(length) {
  if (!chartWindow || chartWindow.start < 0 || chartWindow.end >= length || chartWindow.start >= chartWindow.end) {
    chartWindow = { start: 0, end: length - 1 };
  }
}

function clampChartWindow(start, count, length) {
  const safeCount = Math.max(1, Math.min(count, length));
  const safeStart = Math.max(0, Math.min(length - safeCount, start));
  return { start: safeStart, end: safeStart + safeCount - 1 };
}

function moveChartWindow(deltaBars) {
  if (!latestPayload || !chartState) return false;
  const fullLength = chartState.fullSeries.length;
  if (fullLength <= 1) return false;

  ensureChartWindow(fullLength);
  const currentCount = chartWindow.end - chartWindow.start + 1;
  if (currentCount >= fullLength) return false;

  const next = clampChartWindow(chartWindow.start + deltaBars, currentCount, fullLength);
  if (next.start === chartWindow.start && next.end === chartWindow.end) return false;

  chartWindow = next;
  chartTooltip.hidden = true;
  drawChart(latestPayload);
  return true;
}

function shiftChartWindow(direction) {
  if (!chartWindow || !chartState) return;
  const currentCount = chartWindow.end - chartWindow.start + 1;
  const step = Math.max(1, Math.round(currentCount * 0.65));
  moveChartWindow(direction * step);
}

function visibleChartSeries(fullSeries) {
  ensureChartWindow(fullSeries.length);
  return fullSeries.slice(chartWindow.start, chartWindow.end + 1);
}

function updateChartRangeBadge(fullSeries, visibleSeries) {
  const hasHiddenRange = visibleSeries.length < fullSeries.length;
  panLeftButton.disabled = !hasHiddenRange || chartWindow.start <= 0;
  panRightButton.disabled = !hasHiddenRange || chartWindow.end >= fullSeries.length - 1;
  if (!fullSeries.length || !visibleSeries.length) {
    chartRangeBadge.textContent = "전체 기간";
    return;
  }

  if (visibleSeries.length === fullSeries.length) {
    chartRangeBadge.textContent = "전체 기간";
    return;
  }

  chartRangeBadge.textContent = `${visibleSeries[0].date} ~ ${visibleSeries.at(-1).date} (${visibleSeries.length}일)`;
}

function drawChart(payload, hoverIndex = null) {
  const canvas = chartCanvas;
  const ctx = canvas.getContext("2d");
  const rect = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.max(900, Math.floor(rect.width * ratio));
  canvas.height = Math.floor(rect.height * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

  const width = rect.width;
  const height = rect.height;
  ctx.clearRect(0, 0, width, height);

  const fullSeries = displaySeries(payload);
  if (!fullSeries.length) return;
  const series = visibleChartSeries(fullSeries);
  updateChartRangeBadge(fullSeries, series);

  const pad = { left: 72, right: 22, top: 24, bottom: 44 };
  const plotW = width - pad.left - pad.right;
  const priceH = height * 0.52;
  const rsiH = height * 0.19;
  const obvH = height - priceH - rsiH - pad.top - pad.bottom - 42;
  const priceY = pad.top;
  const rsiY = priceY + priceH + 20;
  const obvY = rsiY + rsiH + 20;
  const x = (index) => pad.left + (index / Math.max(1, series.length - 1)) * plotW;
  const currency = activeCurrency(payload);

  const priceExtent = chartValueExtent(series, ["displayClose", "displayMa20", "displayMa50"]);
  const obvExtent = chartValueExtent(series, ["obv"]);
  const priceScale = makeScale(priceExtent.min, priceExtent.max, priceY, priceH);
  const rsiScale = makeScale(0, 100, rsiY, rsiH);
  const obvScale = makeScale(obvExtent.min, obvExtent.max, obvY, obvH);

  drawPanel(ctx, pad.left, priceY, plotW, priceH, `Price (${currency})`, priceExtent, (value) => formatCompact(value));
  drawPanel(ctx, pad.left, rsiY, plotW, rsiH, "RSI", { min: 0, max: 100 }, (value) => integer.format(value));
  drawPanel(ctx, pad.left, obvY, plotW, obvH, "OBV", obvExtent, formatCompact);
  drawDateAxis(ctx, series, x, obvY + obvH, pad.left, plotW);

  drawLine(ctx, series, "displayClose", x, priceScale, "#0f8b8d", 2.2);
  drawLine(ctx, series, "displayMa20", x, priceScale, "#d64545", 1.4);
  drawLine(ctx, series, "displayMa50", x, priceScale, "#2468a8", 1.4);
  drawRsi(ctx, series, x, rsiScale);
  drawLine(ctx, series, "obv", x, obvScale, "#6f7785", 1.8);
  drawLegend(ctx, pad.left + 8, priceY + 12);

  if (Number.isInteger(hoverIndex)) {
    drawHover(ctx, series, hoverIndex, x, priceY, obvY + obvH);
  }

  chartState = {
    payload,
    fullSeries,
    series,
    pad,
    plotW,
    priceY,
    priceH,
    rsiY,
    rsiH,
    obvY,
    obvH,
    x
  };
}

function drawPanel(ctx, x, y, w, h, label, extent, formatTick) {
  ctx.save();
  ctx.strokeStyle = "#e6edf3";
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = "#728092";
  ctx.font = "12px Segoe UI, sans-serif";
  ctx.fillText(label, x + 8, y + 16);
  ctx.strokeStyle = "#f0f3f6";
  ctx.fillStyle = "#5a6776";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";

  for (let i = 0; i <= 4; i += 1) {
    const ratio = i / 4;
    const yy = y + h * ratio;
    const value = extent.max - (extent.max - extent.min) * ratio;
    ctx.beginPath();
    ctx.moveTo(x, yy);
    ctx.lineTo(x + w, yy);
    ctx.stroke();
    ctx.fillText(formatTick(value), x - 8, yy);
  }

  ctx.restore();
}

function drawDateAxis(ctx, series, xFn, y, left, w) {
  const count = Math.min(6, series.length);
  ctx.save();
  ctx.strokeStyle = "#dfe6ed";
  ctx.fillStyle = "#5a6776";
  ctx.font = "12px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.beginPath();
  ctx.moveTo(left, y);
  ctx.lineTo(left + w, y);
  ctx.stroke();

  for (let i = 0; i < count; i += 1) {
    const index = Math.round((series.length - 1) * (i / Math.max(1, count - 1)));
    const xx = xFn(index);
    ctx.beginPath();
    ctx.moveTo(xx, y);
    ctx.lineTo(xx, y + 5);
    ctx.stroke();
    ctx.fillText(series[index].date.slice(5), xx, y + 20);
  }

  ctx.textAlign = "left";
  ctx.fillText("날짜", left, y + 36);
  ctx.restore();
}

function drawLine(ctx, series, key, xFn, yFn, color, lineWidth) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  let started = false;

  series.forEach((row, index) => {
    const value = row[key];
    if (!Number.isFinite(value)) {
      started = false;
      return;
    }
    const xx = xFn(index);
    const yy = yFn(value);
    if (!started) {
      ctx.moveTo(xx, yy);
      started = true;
    } else {
      ctx.lineTo(xx, yy);
    }
  });

  ctx.stroke();
  ctx.restore();
}

function drawRsi(ctx, series, xFn, yFn) {
  ctx.save();
  ctx.strokeStyle = "#e9b44c";
  ctx.lineWidth = 1;
  for (const level of [30, 70]) {
    const yy = yFn(level);
    ctx.beginPath();
    ctx.moveTo(72, yy);
    ctx.lineTo(ctx.canvas.getBoundingClientRect().width - 22, yy);
    ctx.stroke();
    ctx.fillStyle = "#a66f00";
    ctx.font = "11px Segoe UI, sans-serif";
    ctx.fillText(`${level}`, 76, yy - 4);
  }
  ctx.restore();

  const recent = series.slice(-8).map((row) => row.rsi14).filter(Number.isFinite);
  const rising = recent.length >= 2 && recent.at(-1) > recent[0];
  ctx.save();
  ctx.strokeStyle = rising ? "#d64545" : "#2468a8";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  let started = false;

  series.forEach((row, index) => {
    if (!Number.isFinite(row.rsi14)) {
      started = false;
      return;
    }
    const xx = xFn(index);
    const yy = yFn(row.rsi14);
    if (!started) {
      ctx.moveTo(xx, yy);
      started = true;
    } else {
      ctx.lineTo(xx, yy);
    }
  });

  ctx.stroke();
  ctx.restore();
}

function drawHover(ctx, series, index, xFn, top, bottom) {
  const xx = xFn(index);
  ctx.save();
  ctx.strokeStyle = "rgba(29, 37, 48, 0.35)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(xx, top);
  ctx.lineTo(xx, bottom);
  ctx.stroke();
  ctx.fillStyle = "#1d2530";
  ctx.beginPath();
  ctx.arc(xx, top + 6, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawLegend(ctx, x, y) {
  const items = [
    ["종가", "#0f8b8d"],
    ["MA20", "#d64545"],
    ["MA50", "#2468a8"]
  ];
  ctx.save();
  ctx.font = "12px Segoe UI, sans-serif";
  items.forEach(([label, color], index) => {
    const xx = x + index * 72;
    ctx.fillStyle = color;
    ctx.fillRect(xx, y, 18, 3);
    ctx.fillStyle = "#4d5a67";
    ctx.fillText(label, xx + 24, y + 5);
  });
  ctx.restore();
}

function showChartTooltip(event) {
  if (isPanningChart) return;
  if (!chartState) return;
  const rect = chartCanvas.getBoundingClientRect();
  const xPos = event.clientX - rect.left;
  const { series, pad, plotW, payload } = chartState;
  if (xPos < pad.left || xPos > pad.left + plotW) {
    chartTooltip.hidden = true;
    drawChart(payload);
    return;
  }

  const index = Math.round(((xPos - pad.left) / plotW) * (series.length - 1));
  const clampedIndex = Math.max(0, Math.min(series.length - 1, index));
  const row = series[clampedIndex];
  const currency = activeCurrency(payload);
  drawChart(payload, clampedIndex);
  chartTooltip.hidden = false;
  chartTooltip.innerHTML = `
    <b>${row.date}</b>
    <span>종가 ${formatMoney(row.displayClose, currency)}</span>
    <span>MA20 ${row.displayMa20 ? formatMoney(row.displayMa20, currency) : "-"}</span>
    <span>MA50 ${row.displayMa50 ? formatMoney(row.displayMa50, currency) : "-"}</span>
    <span>RSI ${row.rsi14 ?? "-"}</span>
    <span>OBV ${formatCompact(row.obv)}</span>
    <span>거래량 ${formatCompact(row.volume)}</span>
  `;

  const tooltipWidth = 190;
  const left = Math.min(Math.max(8, xPos + 14), rect.width - tooltipWidth - 8);
  chartTooltip.style.left = `${left}px`;
  chartTooltip.style.top = `${Math.max(8, event.clientY - rect.top - 12)}px`;
}

function handleChartWheel(event) {
  if (!latestPayload || !chartState) return;
  event.preventDefault();

  const fullLength = chartState.fullSeries.length;
  if (fullLength <= 25) return;

  ensureChartWindow(fullLength);
  const currentCount = chartWindow.end - chartWindow.start + 1;
  const factor = event.deltaY < 0 ? 0.75 : 1.33;
  const minCount = Math.min(25, fullLength);
  let nextCount = Math.round(currentCount * factor);
  nextCount = Math.max(minCount, Math.min(fullLength, nextCount));

  if (nextCount >= fullLength - 2) {
    chartWindow = { start: 0, end: fullLength - 1 };
    chartTooltip.hidden = true;
    drawChart(latestPayload);
    return;
  }

  const rect = chartCanvas.getBoundingClientRect();
  const xPos = event.clientX - rect.left;
  const rawRelative = (xPos - chartState.pad.left) / chartState.plotW;
  const relative = Math.max(0, Math.min(1, Number.isFinite(rawRelative) ? rawRelative : 0.5));
  const anchor = chartWindow.start + relative * Math.max(1, currentCount - 1);
  let nextStart = Math.round(anchor - relative * Math.max(1, nextCount - 1));
  nextStart = Math.max(0, Math.min(fullLength - nextCount, nextStart));
  chartWindow = { start: nextStart, end: nextStart + nextCount - 1 };
  chartTooltip.hidden = true;
  drawChart(latestPayload);
}

function resetZoom() {
  if (!latestPayload) return;
  const length = latestPayload.analysis.series.filter((row) => Number.isFinite(row.close)).length;
  chartWindow = { start: 0, end: length - 1 };
  chartTooltip.hidden = true;
  drawChart(latestPayload);
}

function startChartPan(event) {
  if (!latestPayload || !chartState || event.button !== 0) return;
  const fullLength = chartState.fullSeries.length;
  ensureChartWindow(fullLength);
  const currentCount = chartWindow.end - chartWindow.start + 1;
  if (currentCount >= fullLength) return;

  isPanningChart = true;
  panStartX = event.clientX;
  panStartWindow = { ...chartWindow };
  chartTooltip.hidden = true;
  chartCanvas.closest(".chart-wrap")?.classList.add("panning");
  chartCanvas.setPointerCapture?.(event.pointerId);
}

function updateChartPan(event) {
  if (!isPanningChart || !chartState || !panStartWindow) return;
  event.preventDefault();
  const fullLength = chartState.fullSeries.length;
  const currentCount = panStartWindow.end - panStartWindow.start + 1;
  const deltaPixels = panStartX - event.clientX;
  const deltaBars = Math.round((deltaPixels / Math.max(1, chartState.plotW)) * currentCount);
  chartWindow = clampChartWindow(panStartWindow.start + deltaBars, currentCount, fullLength);
  chartTooltip.hidden = true;
  drawChart(latestPayload);
}

function endChartPan(event) {
  if (!isPanningChart) return;
  isPanningChart = false;
  panStartWindow = null;
  chartCanvas.closest(".chart-wrap")?.classList.remove("panning");
  chartCanvas.releasePointerCapture?.(event.pointerId);
}

function stopAutoRefresh() {
  if (refreshTimer) {
    window.clearInterval(refreshTimer);
    refreshTimer = null;
  }
}

function updateAutoRefresh() {
  stopAutoRefresh();
  if (!autoRefreshInput.checked) return;

  const seconds = Number(refreshSecondsInput.value) || 60;
  refreshTimer = window.setInterval(() => {
    analyzeCurrent();
  }, seconds * 1000);
  setStatus(`자동 새로고침이 ${seconds}초 간격으로 켜졌습니다.`);
}

async function analyzeCurrent() {
  if (isAnalyzing) return;
  const symbol = symbolInput.value.trim();
  if (!symbol) {
    setStatus("종목 코드를 입력하세요.", "error");
    return;
  }

  isAnalyzing = true;
  const button = form.querySelector("button[type='submit']");
  button.disabled = true;
  setStatus(`${symbol} 데이터를 불러오고 있습니다.`);

  try {
    const params = new URLSearchParams({
      symbol,
      market: marketInput.value,
      range: rangeInput.value,
      interval: intervalInput.value
    });
    const response = await fetch(`/api/analyze?${params.toString()}`);
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "분석 요청 실패");

    latestPayload = payload;
    chartWindow = null;
    if (!displayCurrency) displayCurrency = nativeCurrency(payload);
    renderSummary(payload);
    renderCategories(payload.decision.categories);
    renderLenses(payload.decision.lenses);
    renderAi(payload.ai);
    renderMarketContext(payload.context);
    drawChart(payload);
  } catch (error) {
    setStatus(error.message, "error");
  } finally {
    button.disabled = false;
    isAnalyzing = false;
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  analyzeCurrent();
});

symbolInput.addEventListener("input", renderSymbolSuggestions);
symbolInput.addEventListener("focus", renderSymbolSuggestions);
symbolInput.addEventListener("blur", () => {
  window.setTimeout(() => {
    symbolSuggestions.hidden = true;
  }, 120);
});

symbolSuggestions.addEventListener("mousedown", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  event.preventDefault();
  selectSuggestion(button);
});

for (const button of document.querySelectorAll(".quick-list button")) {
  button.addEventListener("click", () => {
    symbolInput.value = button.dataset.symbol;
    marketInput.value = button.dataset.market;
    analyzeCurrent();
  });
}

for (const button of currencyButtons) {
  button.addEventListener("click", () => setCurrency(button.dataset.currency));
}

addFolderButton.addEventListener("click", addFolder);
addFavoriteButton.addEventListener("click", addCurrentFavorite);
resetZoomButton.addEventListener("click", resetZoom);
panLeftButton.addEventListener("click", () => shiftChartWindow(-1));
panRightButton.addEventListener("click", () => shiftChartWindow(1));
autoRefreshInput.addEventListener("change", updateAutoRefresh);
refreshSecondsInput.addEventListener("change", updateAutoRefresh);
intervalInput.addEventListener("change", () => {
  if (intervalInput.value === "1m" && !["1d", "5d"].includes(rangeInput.value)) {
    rangeInput.value = "1d";
  }
  if (intervalInput.value === "5m" && !["1d", "5d", "1mo"].includes(rangeInput.value)) {
    rangeInput.value = "5d";
  }
});

favoriteFolders.addEventListener("click", (event) => {
  const folderElement = event.target.closest(".favorite-folder");
  const folderId = folderElement?.dataset.folderId;
  if (!folderId) return;

  const stockButton = event.target.closest(".favorite-stock");
  if (stockButton) {
    loadFavorite(stockButton.dataset.symbol, stockButton.dataset.market);
    return;
  }

  const removeButton = event.target.closest(".remove-favorite");
  if (removeButton) {
    removeFavorite(folderId, removeButton.dataset.symbol, removeButton.dataset.market);
    return;
  }

  if (event.target.closest(".folder-toggle")) {
    toggleFolder(folderId);
  }
});

lensList.addEventListener("click", (event) => {
  const button = event.target.closest(".lens-toggle");
  if (!button) return;

  const item = button.closest(".lens-item");
  const detail = item.querySelector(".lens-detail");
  const expanded = button.getAttribute("aria-expanded") === "true";
  button.setAttribute("aria-expanded", expanded ? "false" : "true");
  detail.hidden = expanded;
});

chartCanvas.addEventListener("mousemove", showChartTooltip);
chartCanvas.addEventListener("wheel", handleChartWheel, { passive: false });
chartCanvas.addEventListener("pointerdown", startChartPan);
chartCanvas.addEventListener("pointermove", updateChartPan);
chartCanvas.addEventListener("pointerup", endChartPan);
chartCanvas.addEventListener("pointercancel", endChartPan);
chartCanvas.addEventListener("mouseleave", () => {
  chartTooltip.hidden = true;
  if (isPanningChart) {
    isPanningChart = false;
    panStartWindow = null;
    chartCanvas.closest(".chart-wrap")?.classList.remove("panning");
  }
  if (latestPayload) drawChart(latestPayload);
});

window.addEventListener("resize", () => {
  if (latestPayload) drawChart(latestPayload);
});

renderFavorites();
updateCurrencyButtons();
analyzeCurrent();
