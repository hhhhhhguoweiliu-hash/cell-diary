export type AiTokenUsage = {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
};

export const AI_CREDIT_POLICY = {
  inputCreditsPerMillion: 600,
  outputCreditsPerMillion: 1800,
  minRequestCredits: 1,
  maxReserveCredits: 120,
  imageReserveTokens: 5_000,
  reserveBuffer: 1.25,
} as const;

function int(value: unknown) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
}

export function creditsFromTokens(usage: AiTokenUsage) {
  const raw =
    (usage.inputTokens * AI_CREDIT_POLICY.inputCreditsPerMillion) / 1_000_000 +
    (usage.outputTokens * AI_CREDIT_POLICY.outputCreditsPerMillion) / 1_000_000;
  return Math.max(AI_CREDIT_POLICY.minRequestCredits, Math.ceil(raw));
}

export function estimateAiCreditReserve(question: string, context: string, imageCount: number, maxOutputTokens: number) {
  const textChars = Math.max(0, question.length + context.length + 1_200);
  const estimatedTextTokens = Math.ceil(textChars / 1.8);
  const estimatedInputTokens = estimatedTextTokens + Math.max(0, imageCount) * AI_CREDIT_POLICY.imageReserveTokens;
  const estimatedOutputTokens = Math.min(maxOutputTokens, imageCount ? 1_200 : 700);
  const base = creditsFromTokens({ inputTokens: estimatedInputTokens, outputTokens: estimatedOutputTokens, totalTokens: estimatedInputTokens + estimatedOutputTokens });
  return Math.min(AI_CREDIT_POLICY.maxReserveCredits, Math.max(AI_CREDIT_POLICY.minRequestCredits, Math.ceil(base * AI_CREDIT_POLICY.reserveBuffer)));
}

export function extractAiTokenUsage(payload: unknown): AiTokenUsage | null {
  if (!payload || typeof payload !== "object") return null;
  const root = payload as { usage?: Record<string, unknown> };
  const usage = root.usage;
  if (!usage || typeof usage !== "object") return null;
  const inputTokens = int(usage.prompt_tokens ?? usage.input_tokens ?? usage.promptTokens ?? usage.inputTokens);
  const outputTokens = int(usage.completion_tokens ?? usage.output_tokens ?? usage.completionTokens ?? usage.outputTokens);
  const totalTokens = int(usage.total_tokens ?? usage.totalTokens) || inputTokens + outputTokens;
  if (!inputTokens && !outputTokens && !totalTokens) return null;
  return { inputTokens, outputTokens, totalTokens };
}

export function estimateActualUsageFallback(question: string, context: string, answer: string, imageCount: number): AiTokenUsage {
  const inputTokens = Math.ceil((question.length + context.length + 1_200) / 1.8) + Math.max(0, imageCount) * AI_CREDIT_POLICY.imageReserveTokens;
  const outputTokens = Math.ceil(Math.max(1, answer.length) / 1.8);
  return { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens };
}
