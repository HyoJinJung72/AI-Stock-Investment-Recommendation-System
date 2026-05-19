"use strict";

function round(value, digits = 2) {
  if (!Number.isFinite(value)) return null;
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
}

function lastFinite(values) {
  for (let index = values.length - 1; index >= 0; index -= 1) {
    if (Number.isFinite(values[index])) return values[index];
  }
  return null;
}

function finiteValueAgo(values, ago) {
  let seen = 0;
  for (let index = values.length - 1; index >= 0; index -= 1) {
    if (!Number.isFinite(values[index])) continue;
    if (seen === ago) return values[index];
    seen += 1;
  }
  return null;
}

function sma(values, period) {
  const result = Array(values.length).fill(null);
  let sum = 0;
  for (let index = 0; index < values.length; index += 1) {
    const value = Number(values[index]);
    sum += value;
    if (index >= period) sum -= Number(values[index - period]);
    if (index >= period - 1) result[index] = sum / period;
  }
  return result;
}

function ema(values, period) {
  const result = Array(values.length).fill(null);
  const k = 2 / (period + 1);
  let count = 0;
  let seed = 0;
  let previous = null;

  for (let index = 0; index < values.length; index += 1) {
    const value = Number(values[index]);
    if (!Number.isFinite(value)) continue;

    if (previous === null) {
      seed += value;
      count += 1;
      if (count === period) {
        previous = seed / period;
        result[index] = previous;
      }
      continue;
    }

    previous = value * k + previous * (1 - k);
    result[index] = previous;
  }

  return result;
}

function rsi(closes, period = 14) {
  const result = Array(closes.length).fill(null);
  if (closes.length <= period) return result;

  let gains = 0;
  let losses = 0;

  for (let index = 1; index <= period; index += 1) {
    const change = closes[index] - closes[index - 1];
    if (change >= 0) gains += change;
    else losses -= change;
  }

  let averageGain = gains / period;
  let averageLoss = losses / period;
  result[period] = rsiFromAverages(averageGain, averageLoss);

  for (let index = period + 1; index < closes.length; index += 1) {
    const change = closes[index] - closes[index - 1];
    const gain = Math.max(change, 0);
    const loss = Math.max(-change, 0);
    averageGain = (averageGain * (period - 1) + gain) / period;
    averageLoss = (averageLoss * (period - 1) + loss) / period;
    result[index] = rsiFromAverages(averageGain, averageLoss);
  }

  return result;
}

function rsiFromAverages(averageGain, averageLoss) {
  if (averageLoss === 0 && averageGain === 0) return 50;
  if (averageLoss === 0) return 100;
  const rs = averageGain / averageLoss;
  return 100 - 100 / (1 + rs);
}

function obv(quotes) {
  const result = Array(quotes.length).fill(null);
  let running = 0;
  result[0] = 0;

  for (let index = 1; index < quotes.length; index += 1) {
    if (quotes[index].close > quotes[index - 1].close) running += quotes[index].volume;
    if (quotes[index].close < quotes[index - 1].close) running -= quotes[index].volume;
    result[index] = running;
  }

  return result;
}

function macd(closes) {
  const ema12 = ema(closes, 12);
  const ema26 = ema(closes, 26);
  const line = closes.map((_, index) => {
    if (!Number.isFinite(ema12[index]) || !Number.isFinite(ema26[index])) return null;
    return ema12[index] - ema26[index];
  });
  const signal = ema(line, 9);
  const histogram = line.map((value, index) => {
    if (!Number.isFinite(value) || !Number.isFinite(signal[index])) return null;
    return value - signal[index];
  });
  return { line, signal, histogram };
}

function linearSlope(values, lookback) {
  const clean = [];
  for (let index = values.length - 1; index >= 0 && clean.length < lookback; index -= 1) {
    if (Number.isFinite(values[index])) clean.unshift(values[index]);
  }

  if (clean.length < Math.max(3, Math.floor(lookback / 2))) {
    return { raw: 0, pct: 0 };
  }

  const n = clean.length;
  const xMean = (n - 1) / 2;
  const yMean = clean.reduce((sum, value) => sum + value, 0) / n;
  let numerator = 0;
  let denominator = 0;

  for (let index = 0; index < n; index += 1) {
    numerator += (index - xMean) * (clean[index] - yMean);
    denominator += (index - xMean) ** 2;
  }

  const raw = denominator === 0 ? 0 : numerator / denominator;
  const base = Math.max(Math.abs(yMean), 1);
  return { raw, pct: raw / base };
}

function maxDrawdown(closes, lookback = 120) {
  const start = Math.max(0, closes.length - lookback);
  let peak = closes[start];
  let drawdown = 0;

  for (let index = start + 1; index < closes.length; index += 1) {
    peak = Math.max(peak, closes[index]);
    drawdown = Math.min(drawdown, closes[index] / peak - 1);
  }

  return drawdown;
}

function annualizedVolatility(closes, lookback = 20) {
  const returns = [];
  const start = Math.max(1, closes.length - lookback);

  for (let index = start; index < closes.length; index += 1) {
    const previous = closes[index - 1];
    if (previous > 0) returns.push(Math.log(closes[index] / previous));
  }

  if (returns.length < 5) return 0;
  const mean = returns.reduce((sum, value) => sum + value, 0) / returns.length;
  const variance = returns.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (returns.length - 1);
  return Math.sqrt(variance) * Math.sqrt(252);
}

function analyzeIndicators(quotes) {
  if (!Array.isArray(quotes) || quotes.length < 50) {
    throw new Error("At least 50 quotes are required.");
  }

  const closes = quotes.map((quote) => quote.close);
  const volumes = quotes.map((quote) => quote.volume || 0);
  const dates = quotes.map((quote) => quote.date);
  const ma20 = sma(closes, 20);
  const ma50 = sma(closes, 50);
  const ma200 = sma(closes, Math.min(200, Math.max(50, Math.floor(quotes.length * 0.7))));
  const rsi14 = rsi(closes, 14);
  const obvSeries = obv(quotes);
  const macdSeries = macd(closes);
  const volumeMa20 = sma(volumes, 20);
  const latestIndex = quotes.length - 1;
  const latestClose = closes[latestIndex];
  const previousClose = closes[latestIndex - 1];
  const rsiLatest = lastFinite(rsi14);
  const obvLatest = lastFinite(obvSeries);
  const rsiPrevious = finiteValueAgo(rsi14, 5);
  const obvPrevious = finiteValueAgo(obvSeries, 10);
  const rsiTrend = linearSlope(rsi14, 7);
  const obvTrend = linearSlope(obvSeries, 12);
  const priceTrend = linearSlope(closes, 20);
  const macdLatest = lastFinite(macdSeries.line);
  const macdSignalLatest = lastFinite(macdSeries.signal);
  const histogramLatest = lastFinite(macdSeries.histogram);
  const latestVolume = volumes[latestIndex];
  const latestVolumeAverage = lastFinite(volumeMa20);
  const periodStart = closes[Math.max(0, latestIndex - 126)];
  const periodReturn = periodStart > 0 ? latestClose / periodStart - 1 : 0;
  const dayChange = previousClose > 0 ? latestClose / previousClose - 1 : 0;
  const drawdown = maxDrawdown(closes);
  const volatility = annualizedVolatility(closes);

  const rsiUp = Number.isFinite(rsiLatest) && Number.isFinite(rsiPrevious)
    ? rsiLatest > rsiPrevious && rsiTrend.raw > 0
    : rsiTrend.raw > 0;
  const obvUp = Number.isFinite(obvLatest) && Number.isFinite(obvPrevious)
    ? obvLatest > obvPrevious && obvTrend.raw > 0
    : obvTrend.raw > 0;

  return {
    rows: quotes.length,
    latest: {
      date: dates[latestIndex],
      close: round(latestClose, 4),
      previousClose: round(previousClose, 4),
      dayChangePct: round(dayChange * 100, 2),
      periodReturnPct: round(periodReturn * 100, 2),
      volume: latestVolume,
      volumeRatio20: latestVolumeAverage ? round(latestVolume / latestVolumeAverage, 2) : null
    },
    movingAverages: {
      ma20: round(lastFinite(ma20), 4),
      ma50: round(lastFinite(ma50), 4),
      ma200: round(lastFinite(ma200), 4),
      priceVsMa20Pct: round((latestClose / lastFinite(ma20) - 1) * 100, 2),
      priceVsMa50Pct: round((latestClose / lastFinite(ma50) - 1) * 100, 2),
      priceVsMa200Pct: round((latestClose / lastFinite(ma200) - 1) * 100, 2)
    },
    momentum: {
      rsi14: round(rsiLatest, 2),
      rsiChange5: Number.isFinite(rsiLatest) && Number.isFinite(rsiPrevious)
        ? round(rsiLatest - rsiPrevious, 2)
        : null,
      rsiSlope: round(rsiTrend.raw, 4),
      obv: round(obvLatest, 0),
      obvChange10: Number.isFinite(obvLatest) && Number.isFinite(obvPrevious)
        ? round(obvLatest - obvPrevious, 0)
        : null,
      obvSlopePct: round(obvTrend.pct * 100, 4),
      priceSlope20Pct: round(priceTrend.pct * 100, 4),
      macd: round(macdLatest, 4),
      macdSignal: round(macdSignalLatest, 4),
      macdHistogram: round(histogramLatest, 4)
    },
    risk: {
      annualizedVolatilityPct: round(volatility * 100, 2),
      maxDrawdown120Pct: round(drawdown * 100, 2)
    },
    personalSignal: {
      category: "personal",
      name: "RSI + OBV 동시 상향",
      rsiUp,
      obvUp,
      bothUp: rsiUp && obvUp,
      status: rsiUp && obvUp ? "buy_watch" : rsiUp || obvUp ? "partial" : "inactive",
      note: rsiUp && obvUp
        ? "RSI와 OBV가 모두 상향입니다. 사용자의 개인 기준에서는 매수 검토 조건이 충족됩니다."
        : "RSI와 OBV가 동시에 상향인 상태는 아닙니다."
    },
    series: quotes.map((quote, index) => ({
      date: quote.date,
      close: round(quote.close, 4),
      volume: quote.volume,
      ma20: round(ma20[index], 4),
      ma50: round(ma50[index], 4),
      rsi14: round(rsi14[index], 2),
      obv: round(obvSeries[index], 0)
    }))
  };
}

module.exports = {
  sma,
  ema,
  rsi,
  obv,
  macd,
  linearSlope,
  analyzeIndicators
};
