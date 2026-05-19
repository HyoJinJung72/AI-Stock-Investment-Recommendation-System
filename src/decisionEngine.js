"use strict";

const RECOMMENDATION = {
  STRONG_BUY: "적극 매수",
  BUY: "매수",
  HOLD: "보류",
  SELL: "매도",
  STRONG_SELL: "적극 매도"
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function recommendationFromScore(score) {
  if (score >= 65) return RECOMMENDATION.STRONG_BUY;
  if (score >= 28) return RECOMMENDATION.BUY;
  if (score > -28) return RECOMMENDATION.HOLD;
  if (score > -65) return RECOMMENDATION.SELL;
  return RECOMMENDATION.STRONG_SELL;
}

function addReason(reasons, condition, text, delta) {
  if (!condition) return 0;
  reasons.push({ text, delta });
  return delta;
}

function evaluatePersonal(analysis) {
  const signal = analysis.personalSignal;
  const rsi = analysis.momentum.rsi14;
  const reasons = [];
  let score = 0;

  score += addReason(
    reasons,
    signal.bothUp,
    "RSI와 OBV가 동시에 상향이라 개인 매수 조건이 충족되었습니다.",
    68
  );
  score += addReason(
    reasons,
    !signal.bothUp && signal.rsiUp && !signal.obvUp,
    "RSI는 상향이지만 OBV 확인이 약해 매수 신호가 절반만 충족되었습니다.",
    12
  );
  score += addReason(
    reasons,
    !signal.bothUp && !signal.rsiUp && signal.obvUp,
    "OBV는 상향이지만 RSI 확인이 약해 매수 신호가 절반만 충족되었습니다.",
    10
  );
  score += addReason(
    reasons,
    !signal.rsiUp && !signal.obvUp,
    "RSI와 OBV가 동시에 상향이 아니므로 개인 기준 매수 조건은 비활성입니다.",
    -42
  );
  score += addReason(
    reasons,
    rsi >= 75,
    "RSI가 과열권에 가까워 추격 매수 위험이 있습니다.",
    -14
  );
  score += addReason(
    reasons,
    rsi >= 45 && rsi <= 68 && signal.bothUp,
    "RSI가 과열권 전 단계에서 상승해 진입 품질이 비교적 양호합니다.",
    8
  );

  score = clamp(score, -100, 100);
  return {
    id: "personal",
    title: "Personal",
    subtitle: "RSI + OBV 동시 상향 전략",
    score: Math.round(score),
    recommendation: recommendationFromScore(score),
    reasons
  };
}

function evaluateTechnical(analysis) {
  const ma = analysis.movingAverages;
  const momentum = analysis.momentum;
  const latest = analysis.latest;
  const reasons = [];
  let score = 0;

  score += addReason(reasons, ma.priceVsMa20Pct > 0, "종가가 20일 이동평균 위에 있습니다.", 12);
  score += addReason(reasons, ma.priceVsMa20Pct <= 0, "종가가 20일 이동평균 아래에 있어 단기 탄력이 약합니다.", -12);
  score += addReason(reasons, ma.ma20 > ma.ma50, "20일선이 50일선 위에 있어 중단기 추세가 우호적입니다.", 14);
  score += addReason(reasons, ma.ma20 <= ma.ma50, "20일선이 50일선 아래라 추세 확인이 부족합니다.", -12);
  score += addReason(reasons, ma.ma50 > ma.ma200, "50일선이 장기 평균 위에 있어 큰 추세가 살아 있습니다.", 12);
  score += addReason(reasons, ma.ma50 <= ma.ma200, "50일선이 장기 평균 아래라 장기 추세 부담이 있습니다.", -12);
  score += addReason(reasons, momentum.macd > momentum.macdSignal, "MACD가 시그널 위에 있어 모멘텀이 개선 중입니다.", 10);
  score += addReason(reasons, momentum.macd <= momentum.macdSignal, "MACD가 시그널 아래라 모멘텀 확인이 필요합니다.", -8);
  score += addReason(reasons, latest.volumeRatio20 >= 1.4 && latest.dayChangePct > 0, "상승일 거래량이 20일 평균보다 커 수급 확인이 붙었습니다.", 8);
  score += addReason(reasons, momentum.rsi14 > 78, "RSI 과열로 단기 되돌림 가능성이 커졌습니다.", -16);
  score += addReason(reasons, momentum.rsi14 < 30, "RSI 과매도권이라 반등 가능성은 있으나 추세 확인이 필요합니다.", 8);

  score = clamp(score, -100, 100);
  return {
    id: "technical",
    title: "Technical",
    subtitle: "추세, 이동평균, MACD, 거래량",
    score: Math.round(score),
    recommendation: recommendationFromScore(score),
    reasons
  };
}

function evaluateMomentum(analysis) {
  const latest = analysis.latest;
  const momentum = analysis.momentum;
  const reasons = [];
  let score = 0;

  score += addReason(reasons, latest.periodReturnPct > 15, "최근 6개월 기준 가격 모멘텀이 강합니다.", 24);
  score += addReason(reasons, latest.periodReturnPct >= 3 && latest.periodReturnPct <= 15, "최근 6개월 모멘텀이 완만하게 우상향입니다.", 12);
  score += addReason(reasons, latest.periodReturnPct < -10, "최근 6개월 수익률이 크게 약해 추세 추종 관점에서는 불리합니다.", -24);
  score += addReason(reasons, momentum.priceSlope20Pct > 0.05, "20거래일 가격 기울기가 상승 방향입니다.", 14);
  score += addReason(reasons, momentum.priceSlope20Pct <= 0, "20거래일 가격 기울기가 둔화 또는 하락입니다.", -14);
  score += addReason(reasons, momentum.obvChange10 > 0, "OBV가 10거래일 전보다 높아 누적 수급이 개선되었습니다.", 14);
  score += addReason(reasons, momentum.obvChange10 <= 0, "OBV가 10거래일 전보다 낮아 수급 모멘텀이 약합니다.", -12);
  score += addReason(reasons, latest.volumeRatio20 >= 1.8 && latest.dayChangePct < 0, "하락일 거래량이 커 분산 매도 신호가 의심됩니다.", -16);

  score = clamp(score, -100, 100);
  return {
    id: "momentum",
    title: "Momentum / Quant",
    subtitle: "가격 모멘텀과 수급 팩터",
    score: Math.round(score),
    recommendation: recommendationFromScore(score),
    reasons
  };
}

function evaluateRisk(analysis) {
  const risk = analysis.risk;
  const reasons = [];
  let score = 0;

  score += addReason(reasons, risk.annualizedVolatilityPct < 28, "연율화 변동성이 비교적 낮아 포지션 관리가 수월합니다.", 16);
  score += addReason(reasons, risk.annualizedVolatilityPct >= 45, "연율화 변동성이 높아 손절/비중 관리가 중요합니다.", -20);
  score += addReason(reasons, risk.maxDrawdown120Pct > -12, "최근 120거래일 최대 낙폭이 제한적입니다.", 14);
  score += addReason(reasons, risk.maxDrawdown120Pct <= -25, "최근 120거래일 낙폭이 커 회복 확인이 필요합니다.", -24);
  score += addReason(
    reasons,
    risk.annualizedVolatilityPct >= 28 && risk.annualizedVolatilityPct < 45,
    "변동성이 중간 수준이라 분할 진입과 손절선 설정이 적합합니다.",
    -2
  );

  score = clamp(score, -100, 100);
  return {
    id: "risk",
    title: "Risk",
    subtitle: "변동성, 낙폭, 포지션 관리",
    score: Math.round(score),
    recommendation: recommendationFromScore(score),
    reasons
  };
}

function investorLenses(analysis) {
  const ma = analysis.movingAverages;
  const latest = analysis.latest;
  const risk = analysis.risk;
  const personal = analysis.personalSignal;

  return [
    {
      name: "Buffett / Graham식 가치·퀄리티",
      stance: "보류",
      note: "현재 MVP는 재무제표와 밸류에이션을 불러오지 않으므로 내재가치 판단은 중립으로 둡니다.",
      details: [
        {
          title: "판단 원리",
          body: "가치·퀄리티 관점은 가격 차트보다 기업의 이익 체력, 현금흐름, 부채 부담, ROE, 밸류에이션을 우선합니다."
        },
        {
          title: "현재 데이터 한계",
          body: "지금 앱은 차트 데이터 중심이므로 PER, PBR, FCF, 부채비율, 매출 성장률을 직접 반영하지 않습니다."
        },
        {
          title: "활용 방법",
          body: "이 렌즈가 보류로 나와도 차트가 나쁘다는 뜻은 아닙니다. 재무 데이터가 붙기 전까지는 장기 투자 확신을 낮게 보는 보수적 표시입니다."
        }
      ]
    },
    {
      name: "O'Neil / Minervini식 추세 추종",
      stance: ma.priceVsMa50Pct > 0 && ma.ma20 > ma.ma50 ? "긍정" : "신중",
      note: ma.priceVsMa50Pct > 0 && ma.ma20 > ma.ma50
        ? "가격이 주요 평균 위에 있고 중단기 배열이 좋아 추세 추종 관점에서는 관심 구간입니다."
        : "주요 이동평균 배열이 완전하지 않아 돌파 이후 확인 매매가 더 적합합니다.",
      details: [
        {
          title: "판단 원리",
          body: "강한 종목은 보통 20일선과 50일선 위에서 움직이고, 가격 상승과 거래량 증가가 함께 나타납니다."
        },
        {
          title: "현재 반영 지표",
          body: `20일선 대비 ${ma.priceVsMa20Pct}%, 50일선 대비 ${ma.priceVsMa50Pct}% 위치와 20일선/50일선 배열을 함께 봅니다.`
        },
        {
          title: "확인 포인트",
          body: "매수 전에는 돌파 당일 거래량, 전고점 부근 매물 소화, 20일선 이탈 여부를 같이 확인하는 편이 좋습니다."
        }
      ]
    },
    {
      name: "Peter Lynch / Fisher식 성장주 관점",
      stance: "조건부",
      note: "차트상 모멘텀은 참고할 수 있으나 매출 성장, 이익률, TAM, 제품 경쟁력 데이터가 필요합니다.",
      details: [
        {
          title: "판단 원리",
          body: "성장주 관점은 주가 추세뿐 아니라 매출 성장률, 영업이익률 개선, 시장 규모, 제품 경쟁력, 장기 성장 스토리를 봅니다."
        },
        {
          title: "현재 반영 지표",
          body: `차트 데이터에서는 최근 기간 수익률 ${latest.periodReturnPct}%와 가격 기울기, RSI를 성장 기대의 간접 신호로만 사용합니다.`
        },
        {
          title: "확인 포인트",
          body: "실전에서는 최근 실적 발표, 가이던스, 신규 제품, 경쟁사 대비 성장률을 확인해야 이 렌즈의 신뢰도가 올라갑니다."
        }
      ]
    },
    {
      name: "퀀트 모멘텀·수급 팩터",
      stance: latest.periodReturnPct > 10 && personal.obvUp ? "긍정" : "혼합",
      note: latest.periodReturnPct > 10 && personal.obvUp
        ? "가격 모멘텀과 OBV 수급이 같은 방향이라 팩터 점수가 우호적입니다."
        : "가격 모멘텀과 수급 팩터가 완전히 같은 방향은 아닙니다.",
      details: [
        {
          title: "판단 원리",
          body: "퀀트 모멘텀은 최근 잘 오른 종목이 단기적으로 더 강할 수 있다는 경향을 활용하고, OBV는 거래량이 상승일에 누적되는지 봅니다."
        },
        {
          title: "현재 반영 지표",
          body: `최근 기간 수익률은 ${latest.periodReturnPct}%이고, OBV는 ${personal.obvUp ? "상향" : "상향 확인 전"} 상태입니다.`
        },
        {
          title: "확인 포인트",
          body: "모멘텀은 급락장이나 실적 쇼크에 취약할 수 있으므로 손절선과 리밸런싱 주기를 먼저 정해두는 편이 좋습니다."
        }
      ]
    },
    {
      name: "리스크 패리티·손실 제한 관점",
      stance: risk.annualizedVolatilityPct >= 45 || risk.maxDrawdown120Pct <= -25 ? "방어" : "허용",
      note: risk.annualizedVolatilityPct >= 45 || risk.maxDrawdown120Pct <= -25
        ? "변동성 또는 낙폭 부담이 커서 진입하더라도 비중 축소와 손절선이 먼저입니다."
        : "변동성과 낙폭이 과도한 위험 신호로 보이지는 않습니다.",
      details: [
        {
          title: "판단 원리",
          body: "리스크 관점은 수익 가능성보다 먼저 한 번 틀렸을 때 계좌에 생길 손실 규모를 제한하는 데 초점을 둡니다."
        },
        {
          title: "현재 반영 지표",
          body: `연율화 변동성은 ${risk.annualizedVolatilityPct}%, 최근 120거래일 최대 낙폭은 ${risk.maxDrawdown120Pct}%입니다.`
        },
        {
          title: "활용 방법",
          body: "변동성이 크면 같은 확신도에서도 매수 비중을 줄이고, 20일선 또는 최근 저점 기준으로 손절선을 더 엄격히 잡는 편이 좋습니다."
        }
      ]
    }
  ];
}

function confidenceScore(categories, source, rows) {
  const scores = categories.map((category) => category.score);
  const average = scores.reduce((sum, value) => sum + value, 0) / scores.length;
  const dispersion = scores.reduce((sum, value) => sum + Math.abs(value - average), 0) / scores.length;
  let confidence = 78 - dispersion * 0.35;
  if (source !== "yahoo") confidence -= 25;
  if (rows < 120) confidence -= 10;
  return Math.round(clamp(confidence, 20, 92));
}

function buildDecision(input) {
  const { analysis, source, warnings } = input;
  const categories = [
    evaluatePersonal(analysis),
    evaluateTechnical(analysis),
    evaluateMomentum(analysis),
    evaluateRisk(analysis)
  ];
  const weights = {
    personal: 0.25,
    technical: 0.34,
    momentum: 0.26,
    risk: 0.15
  };
  const weightedScore = categories.reduce((sum, category) => {
    return sum + category.score * weights[category.id];
  }, 0);
  const score = Math.round(clamp(weightedScore, -100, 100));
  const recommendation = recommendationFromScore(score);
  const confidence = confidenceScore(categories, source, analysis.rows);
  const strongest = categories
    .flatMap((category) => category.reasons.map((reason) => ({ ...reason, category: category.title })))
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    .slice(0, 5);

  return {
    score,
    recommendation,
    confidence,
    categories,
    lenses: investorLenses(analysis),
    summary: `${recommendation} 의견입니다. 종합 점수는 ${score}점이며, 신뢰도는 ${confidence}%입니다.`,
    keyReasons: strongest,
    playbook: {
      buy: [
        "RSI와 OBV가 계속 동반 상향인지 확인합니다.",
        "종가가 20일선 위에서 유지되고 거래량이 평균 이상이면 분할 진입을 검토합니다.",
        "첫 진입은 전체 계획 비중의 일부로 제한합니다."
      ],
      hold: [
        "RSI 또는 OBV 중 하나만 상승이면 보류하고 다음 종가 확인을 기다립니다.",
        "MACD가 시그널 위로 회복하는지 확인합니다."
      ],
      sell: [
        "RSI와 OBV가 동시에 하향 전환하면 매도 또는 비중 축소를 검토합니다.",
        "20일선 이탈 후 회복 실패가 이어지면 손절 기준을 우선합니다."
      ]
    },
    warnings: [
      ...(warnings || []),
      "본 결과는 교육·의사결정 보조용이며 투자 손익을 보장하지 않습니다.",
      "재무제표, 뉴스, 공시, 애널리스트 추정치가 포함되지 않은 차트 중심 MVP 분석입니다."
    ]
  };
}

module.exports = {
  RECOMMENDATION,
  recommendationFromScore,
  buildDecision
};
