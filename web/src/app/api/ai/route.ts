import { NextResponse } from "next/server";

export const runtime = "nodejs";

const TOKENHUB_BASE = "https://tokenhub.tencentmaas.com/v1";
const DEFAULT_MODEL = "deepseek/deepseek-v4-flash-vision-exp";
const SYSTEM_INSTRUCTIONS = `你是“显微日记”的科研记录助手。你的任务是帮助用户整理实验记录、发现信息缺口、提出可验证的下一步记录建议，并把经验结构化为 Protocol 草案。

必须遵守：
1. 只把 CONTEXT 中的内容当作用户提供的实验事实，不得补造实验结果、文献或数值。
2. 明确区分“已观察事实 / 推测 / 建议验证”。同行回复也不是 ground truth。
3. 涉及细胞状态、污染、实验失败等判断时，说明证据限制，并优先建议可记录、可复查、可对照的下一步。
4. 不把 AI 输出描述成已验证结论，不替用户修改原始记录。
5. 若用户要求整理 Protocol，保留版本、关键变量、注意事项和需要用户确认的参数。
6. 回答优先简洁、结构化、可执行。`;

type AssistantRequest = {
  question?: unknown;
  context?: unknown;
};

type AiConfig = {
  apiKey: string;
  model: string;
  endpoint: string;
  provider: string;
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

export async function GET() {
  const config = getConfig();
  return NextResponse.json({
    configured: Boolean(config.apiKey),
    modelConfigured: Boolean(config.model),
    provider: config.provider,
    model: config.model,
    imageInputEnabled: false,
    contextPolicy: "explicit-text-only",
  });
}

export async function POST(request: Request) {
  let body: AssistantRequest;
  try {
    body = await request.json() as AssistantRequest;
  } catch {
    return NextResponse.json({ success: false, error: "INVALID_JSON" }, { status: 400 });
  }

  const question = typeof body.question === "string" ? body.question.trim() : "";
  const context = typeof body.context === "string" ? body.context.trim() : "";
  if (!question) return NextResponse.json({ success: false, error: "QUESTION_REQUIRED" }, { status: 400 });
  if (question.length > 4_000) return NextResponse.json({ success: false, error: "QUESTION_TOO_LONG" }, { status: 400 });
  if (context.length > 18_000) return NextResponse.json({ success: false, error: "CONTEXT_TOO_LONG" }, { status: 400 });

  const config = getConfig();
  if (!config.apiKey) {
    return NextResponse.json({ success: false, error: "AI_NOT_CONFIGURED" }, { status: 503 });
  }

  try {
    const upstream = await fetch(config.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      cache: "no-store",
      body: JSON.stringify({
        model: config.model,
        stream: false,
        temperature: 0.2,
        max_tokens: 1400,
        thinking: { type: "disabled" },
        messages: [
          { role: "system", content: SYSTEM_INSTRUCTIONS },
          {
            role: "user",
            content: `CONTEXT（由用户显式选择；未包含图片二进制）：\n${context || "未选择实验上下文"}\n\nUSER QUESTION:\n${question}`,
          },
        ],
      }),
    });

    if (!upstream.ok) {
      const detail = (await upstream.text()).slice(0, 500);
      console.error("[AI] upstream failed", { provider: config.provider, status: upstream.status, detail });
      return NextResponse.json({ success: false, error: "AI_UPSTREAM_FAILED", status: upstream.status }, { status: 502 });
    }
    const payload = await upstream.json() as unknown;
    const answer = extractText(payload);
    if (!answer) return NextResponse.json({ success: false, error: "AI_EMPTY_RESPONSE" }, { status: 502 });
    return NextResponse.json({
      success: true,
      answer,
      provider: config.provider,
      model: config.model,
      imageInputEnabled: false,
    });
  } catch (error) {
    console.error("[AI] request failed", error instanceof Error ? error.message : "unknown");
    return NextResponse.json({ success: false, error: "AI_REQUEST_FAILED" }, { status: 502 });
  }
}
