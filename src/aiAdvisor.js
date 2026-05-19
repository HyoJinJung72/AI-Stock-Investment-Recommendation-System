"use strict";

function compactForPrompt({ marketData, analysis, decision }) {
  return {
    symbol: marketData.symbol,
    source: marketData.source,
    latest: analysis.latest,
    movingAverages: analysis.movingAverages,
    momentum: analysis.momentum,
    risk: analysis.risk,
    personalSignal: analysis.personalSignal,
    decision: {
      score: decision.score,
      recommendation: decision.recommendation,
      confidence: decision.confidence,
      keyReasons: decision.keyReasons
    }
  };
}

function localAdvisor(decision) {
  const positive = decision.keyReasons.filter((reason) => reason.delta > 0).slice(0, 2);
  const negative = decision.keyReasons.filter((reason) => reason.delta < 0).slice(0, 2);

  return {
    enabled: false,
    provider: "local",
    text: [
      decision.summary,
      positive.length ? `긍정 요인: ${positive.map((reason) => reason.text).join(" ")}` : "",
      negative.length ? `주의 요인: ${negative.map((reason) => reason.text).join(" ")}` : "",
      "AI API 키가 없어서 로컬 설명 엔진으로 요약했습니다."
    ].filter(Boolean).join("\n")
  };
}

function extractResponseText(payload) {
  if (typeof payload.output_text === "string") return payload.output_text;
  const chunks = [];
  for (const item of payload.output || []) {
    for (const content of item.content || []) {
      if (content.type === "output_text" && content.text) chunks.push(content.text);
      if (content.type === "text" && content.text) chunks.push(content.text);
    }
  }
  return chunks.join("\n").trim();
}

async function maybeEnhanceWithOpenAI(input) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return localAdvisor(input.decision);

  const model = process.env.OPENAI_MODEL || "gpt-4.1-mini";
  const payload = compactForPrompt(input);
  const prompt = [
    "너는 투자 의사결정 보조 앱의 한국어 분석가다.",
    "사용자에게 확정적 수익을 약속하지 말고, 차트 기반 판단의 근거와 반대 시나리오를 간결하게 설명하라.",
    "추천 등급은 입력 decision.recommendation을 유지하라.",
    "저명 투자자 스타일은 과장하지 말고, 재무제표 데이터가 없으면 한계를 명시하라.",
    "",
    JSON.stringify(payload, null, 2)
  ].join("\n");

  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model,
        input: prompt,
        temperature: 0.2,
        max_output_tokens: 700
      })
    });

    if (!response.ok) {
      throw new Error(`OpenAI API returned ${response.status}.`);
    }

    const data = await response.json();
    const text = extractResponseText(data);
    if (!text) throw new Error("OpenAI API response did not contain text.");

    return {
      enabled: true,
      provider: "openai",
      model,
      text
    };
  } catch (error) {
    const fallback = localAdvisor(input.decision);
    return {
      ...fallback,
      provider: "local-fallback",
      error: error.message
    };
  }
}

module.exports = {
  maybeEnhanceWithOpenAI
};
