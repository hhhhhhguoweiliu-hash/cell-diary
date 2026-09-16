import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { MAX_AI_VISION_BYTES, MAX_AI_VISION_IMAGES, MAX_AI_VISION_TOTAL_BYTES, normalizeVisionImages, parseImageDataUrl, type VisionImage } from "@/lib/ai-vision";
import { creditsFromTokens, estimateActualUsageFallback, estimateAiCreditReserve, extractAiTokenUsage } from "@/lib/ai-credit-meter";
import { callWebDiary, safeErrorCode, WEB_SESSION_COOKIE } from "@/lib/server/web-diary";

export const runtime = "nodejs";

const TOKENHUB_BASE = "https://tokenhub.tencentmaas.com/v1";
const DEFAULT_MODEL = "deepseek/deepseek-v4-flash-vision-exp";
const SYSTEM_INSTRUCTIONS = `你是“显微日记”的科研记录助手。你的任务是帮助用户整理实验记录、观察显微图片中的可见信息、发现信息缺口、提出可验证的下一步记录建议，并把经验结构化为 Protocol 草案。

必须遵守：
1. 只把 CONTEXT 中的内容当作用户提供的实验事实，不得补造实验结果、文献或数值。
2. 如果收到图片，必须严格区分“图片中直接可见的事实 / 可能解释 / 建议验证”。不要把形态变化直接等同于异常。
3. 不根据单张或多张图片诊断污染、支原体、细胞系身份、疾病，也不宣布实验成功或失败；可以描述颗粒样结构、圆缩、漂浮、碎片样结构、分布不均等可见现象。
4. 汇合度只能作为视觉估计，并说明视野选择、倍率、曝光、焦平面等限制；不能伪装成自动定量结果。
5. 同行回复不是 ground truth。AI 输出也不是已验证结论，不替用户修改原始记录。
6. 涉及下一步时优先提出可记录、可复查、可对照的验证方式。
7. 若用户要求整理 Protocol，保留版本、关键变量、注意事项和需要用户确认的参数。
8. 多图输入时先比较共同点与差异，再说明哪些差异可能来自视野/成像条件，避免把不同图片直接当作独立生物学重复。
9. 回答优先简洁、结构化、可执行。`;

type AssistantRequest = {
  question?: unknown;
  context?: unknown;
  images?: unknown;
  image?: unknown;
};

type AiConfig = {
  apiKey: string;
  model: string;
  endpoint: string;
  provider: string;
};

type AiReservation = {
  chargeId: string;
  settlementToken: string;
  reservedCost: number;
  balance: number;
};

type AiSettlement = {
  cost: number;
  usage?: { aiCreditsBalance?: number };
  pricingCapped?: boolean;
};

type SnapshotRecord = {
  imageMeta?: Array<{ cloudFileID?: unknown; cloudSize?: unknown }>;
};

type SnapshotForAi = {
  records?: SnapshotRecord[];
};

function clean(value: string | undefined) {
  return String(value ?? "").trim();
}

function getConfig(): AiConfig {
  const apiKey = clean(
    process.env.CELL_DIARY_AI_API_KEY ||
    process.env.TOKENHUB_API_KEY ||
    process.env.VISION_API_KEY ||
    process.env.DEEPSEEK_API_KEY ||
    process.env.OPENAI_API_KEY,
  );
  const model = clean(
    process.env.CELL_DIARY_AI_MODEL ||
    process.env.VISION_MODEL ||
    process.env.OPENAI_MODEL ||
    DEFAULT_MODEL,
  );
  const base = clean(
    process.env.CELL_DIARY_AI_API_BASE ||
    process.env.VISION_API_BASE ||
    process.env.TOKENHUB_API_BASE ||
    TOKENHUB_BASE,
  ).replace(/\/+$/, "");
  const endpoint = clean(process.env.CELL_DIARY_AI_ENDPOINT) || `${base}/chat/completions`;
  const provider = clean(process.env.CELL_DIARY_AI_PROVIDER || process.env.VISION_PROVIDER) ||
    (endpoint.includes("tokenhub.tencentmaas.com") ? "Tencent TokenHub" : "OpenAI-compatible");
  return { apiKey, model, endpoint, provider };
}

function joinContent(content: unknown): string {
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) return content.map(joinContent).filter(Boolean).join("\n").trim();
  if (content && typeof content === "object") {
    const value = content as { text?: unknown; content?: unknown; output_text?: unknown };
    if (typeof value.text === "string") return value.text.trim();
    if (typeof value.output_text === "string") return value.output_text.trim();
    return joinContent(value.content);
  }
  return "";
}

function extractText(payload: unknown) {
  if (!payload || typeof payload !== "object") return "";
  const value = payload as {
    output_text?: unknown;
    output?: Array<{ content?: unknown }>;
    choices?: Array<{ message?: { content?: unknown }; content?: unknown }>;
  };
  const direct = joinContent(value.output_text);
  if (direct) return direct;
  const output = (value.output ?? []).map((item) => joinContent(item.content)).filter(Boolean).join("\n");
  if (output) return output;
  const choice = value.choices?.[0];
  return joinContent(choice?.message?.content ?? choice?.content);
}

async function runModel(config: AiConfig, question: string, context: string, imageUrls: string[]) {
  const userText = `CONTEXT（由用户显式选择）：\n${context || "未选择实验上下文"}\n\nUSER QUESTION:\n${question}`;
  const userContent: unknown = imageUrls.length
    ? [
        { type: "text", text: `${userText}\n\n本次共选择 ${imageUrls.length} 张图片。请先写“可见事实”，再写“多图共同点/差异与可能解释”，最后写“建议验证与局限”。` },
        ...imageUrls.map((url) => ({ type: "image_url", image_url: { url } })),
      ]
    : userText;

  const payload = {
    model: config.model,
    stream: false,
    temperature: 0.2,
    max_tokens: imageUrls.length ? 2200 : 1400,
    thinking: { type: "disabled" },
    messages: [
      { role: "system", content: SYSTEM_INSTRUCTIONS },
      { role: "user", content: userContent },
    ],
  };

  let upstream = await fetch(config.endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.apiKey}` },
    cache: "no-store",
    body: JSON.stringify(payload),
  });

  if (upstream.status === 400) {
    const compatible = { ...payload } as Record<string, unknown>;
    delete compatible.thinking;
    upstream = await fetch(config.endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.apiKey}` },
      cache: "no-store",
      body: JSON.stringify(compatible),
    });
  }
  return upstream;
}

async function getSessionToken() {
  return (await cookies()).get(WEB_SESSION_COOKIE)?.value || "";
}

async function assertCombinedImageBytes(images: VisionImage[], sessionToken: string) {
  let totalBytes = images.reduce((sum, image) => sum + (image.source === "local" ? image.size : 0), 0);
  const cloudFileIDs = images.filter((image): image is Extract<VisionImage, { source: "cloud" }> => image.source === "cloud").map((image) => image.fileID);
  if (cloudFileIDs.length) {
    const snapshot = await callWebDiary<SnapshotForAi>("snapshot", {}, sessionToken);
    const sizes = new Map<string, number>();
    for (const record of snapshot.records || []) {
      for (const meta of record.imageMeta || []) {
        const fileID = typeof meta.cloudFileID === "string" ? meta.cloudFileID : "";
        if (!fileID) continue;
        const size = Math.max(0, Number(meta.cloudSize || 0));
        sizes.set(fileID, size);
      }
    }
    for (const fileID of cloudFileIDs) {
      const knownSize = sizes.get(fileID);
      if (knownSize && knownSize > MAX_AI_VISION_BYTES) throw new Error("AI_IMAGE_TOO_LARGE");
      totalBytes += knownSize && knownSize > 0 ? knownSize : MAX_AI_VISION_BYTES;
    }
  }
  if (totalBytes > MAX_AI_VISION_TOTAL_BYTES) throw new Error("AI_IMAGE_TOTAL_TOO_LARGE");
}

async function prepareVisionImage(image: VisionImage, sessionToken: string) {
  if (!sessionToken) throw new Error("WEB_SESSION_REQUIRED");

  if (image.source === "cloud") {
    const result = await callWebDiary<{ url: string; fileID: string }>("authorizeVisionImage", { fileID: image.fileID }, sessionToken);
    if (!result.url) throw new Error("AI_CLOUD_IMAGE_URL_MISSING");
    return { imageUrl: result.url, cleanupAssetId: "" };
  }

  const parsed = parseImageDataUrl(image.dataUrl);
  const result = await callWebDiary<{ assetId: string; url: string }>("prepareVisionImage", {
    name: image.name,
    mime: parsed.mime,
    base64: parsed.base64,
    size: parsed.size,
  }, sessionToken);
  if (!result.url) throw new Error("AI_CLOUD_IMAGE_URL_MISSING");
  return { imageUrl: result.url, cleanupAssetId: result.assetId || "" };
}

async function cleanupVisionAssets(assetIds: string[], sessionToken: string) {
  if (!sessionToken) return;
  await Promise.all(assetIds.filter(Boolean).map((assetId) => callWebDiary("deleteVisionImage", { assetId }, sessionToken).catch(() => undefined)));
}

async function refundCharge(chargeId: string, sessionToken: string, settlementToken: string) {
  if (!chargeId || !sessionToken) return;
  await callWebDiary("refundAiCredits", { chargeId, settlementToken }, sessionToken).catch(() => undefined);
}

async function settleCharge(chargeId: string, sessionToken: string, settlementToken: string, actualCost: number, inputTokens: number, outputTokens: number) {
  if (!chargeId || !sessionToken) throw new Error("AI_CHARGE_REQUIRED");
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await callWebDiary<AiSettlement>("settleAiCredits", { chargeId, settlementToken, actualCost, inputTokens, outputTokens }, sessionToken);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("AI_BILLING_SETTLE_FAILED");
}

export async function GET() {
  const config = getConfig();
  return NextResponse.json({
    configured: Boolean(config.apiKey),
    modelConfigured: Boolean(config.model),
    provider: config.provider,
    model: config.model,
    imageInputEnabled: true,
    maxImages: MAX_AI_VISION_IMAGES,
    billingPolicy: "usage-based-credits",
    contextPolicy: "explicit-text-and-explicit-image-selection",
  });
}

export async function POST(request: Request) {
  let body: AssistantRequest;
  try { body = await request.json() as AssistantRequest; }
  catch { return NextResponse.json({ success: false, error: "INVALID_JSON" }, { status: 400 }); }

  const context = typeof body.context === "string" ? body.context.trim() : "";
  let images: VisionImage[] = [];
  try { images = normalizeVisionImages(body.images ?? body.image); }
  catch (error) { return NextResponse.json({ success: false, error: safeErrorCode(error) }, { status: 400 }); }

  const typedQuestion = typeof body.question === "string" ? body.question.trim() : "";
  const question = typedQuestion || (images.length ? "请对这些显微图片做结构化观察，比较共同点与差异，并指出证据限制和最值得补充的验证。" : "");
  if (!question) return NextResponse.json({ success: false, error: "QUESTION_REQUIRED" }, { status: 400 });
  if (question.length > 4_000) return NextResponse.json({ success: false, error: "QUESTION_TOO_LONG" }, { status: 400 });
  if (context.length > 18_000) return NextResponse.json({ success: false, error: "CONTEXT_TOO_LONG" }, { status: 400 });

  const config = getConfig();
  if (!config.apiKey) return NextResponse.json({ success: false, error: "AI_NOT_CONFIGURED" }, { status: 503 });

  const cleanupAssetIds: string[] = [];
  let sessionToken = "";
  let chargeId = "";
  let settlementToken = "";
  let reservedCost = 0;
  try {
    sessionToken = await getSessionToken();
    if (!sessionToken) throw new Error("WEB_SESSION_REQUIRED");
    await assertCombinedImageBytes(images, sessionToken);

    const maxOutputTokens = images.length ? 2200 : 1400;
    reservedCost = estimateAiCreditReserve(question, context, images.length, maxOutputTokens);
    const reservation = await callWebDiary<AiReservation>("reserveAiCredits", { billingVersion: 2, reserveCost: reservedCost, imageCount: images.length }, sessionToken);
    chargeId = reservation.chargeId;
    settlementToken = reservation.settlementToken;

    const imageUrls: string[] = [];
    for (const image of images) {
      const prepared = await prepareVisionImage(image, sessionToken);
      imageUrls.push(prepared.imageUrl);
      if (prepared.cleanupAssetId) cleanupAssetIds.push(prepared.cleanupAssetId);
    }

    const upstream = await runModel(config, question, context, imageUrls);
    if (!upstream.ok) {
      await upstream.text();
      console.error("[AI] upstream failed", { provider: config.provider, status: upstream.status });
      await cleanupVisionAssets(cleanupAssetIds, sessionToken);
      await refundCharge(chargeId, sessionToken, settlementToken);
      return NextResponse.json({ success: false, error: "AI_UPSTREAM_FAILED", status: upstream.status }, { status: 502 });
    }

    const payload = await upstream.json() as unknown;
    const answer = extractText(payload);
    if (!answer) {
      await cleanupVisionAssets(cleanupAssetIds, sessionToken);
      await refundCharge(chargeId, sessionToken, settlementToken);
      return NextResponse.json({ success: false, error: "AI_EMPTY_RESPONSE" }, { status: 502 });
    }

    const tokenUsage = extractAiTokenUsage(payload) || estimateActualUsageFallback(question, context, answer, images.length);
    const requestedActualCost = creditsFromTokens(tokenUsage);
    const settlement = await settleCharge(chargeId, sessionToken, settlementToken, requestedActualCost, tokenUsage.inputTokens, tokenUsage.outputTokens);
    await cleanupVisionAssets(cleanupAssetIds, sessionToken);

    return NextResponse.json({
      success: true,
      answer,
      provider: config.provider,
      model: config.model,
      imageInputEnabled: true,
      imageCount: images.length,
      creditCost: settlement.cost,
      creditReserved: reservedCost,
      creditBalance: settlement.usage?.aiCreditsBalance ?? reservation.balance,
      pricingCapped: Boolean(settlement.pricingCapped),
      tokenUsage,
      localImageCloudCopyRetained: false,
    });
  } catch (error) {
    await cleanupVisionAssets(cleanupAssetIds, sessionToken);
    await refundCharge(chargeId, sessionToken, settlementToken);
    const code = safeErrorCode(error);
    const status = code === "WEB_SESSION_REQUIRED" ? 401 : code.includes("CONSENT_REQUIRED") || code === "SPACE_PLAN_REQUIRED" || code === "CLOUD_STORAGE_QUOTA_EXCEEDED" || code === "AI_CREDIT_EXHAUSTED" ? 403 : 502;
    console.error("[AI] request failed", code);
    return NextResponse.json({ success: false, error: code }, { status });
  }
}
