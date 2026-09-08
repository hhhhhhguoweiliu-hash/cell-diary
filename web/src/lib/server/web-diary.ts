const DEFAULT_WEB_DIARY_GATEWAY = "https://cloud1-d7gshvnkrf026e713-1473379473.ap-shanghai.app.tcloudbase.com/webDiary";

export const WEB_SESSION_COOKIE = "cell_diary_web_session_v1";

export type WebDiaryUsage = {
  usedBytes: number;
  quotaBytes: number;
  remainingBytes: number;
  plan: string;
  planActive: boolean;
  planExpiresAt?: number | null;
  spaceState?: "free" | "active" | "grace" | "expired";
  spaceGraceUntil?: number | null;
  textSyncConsent?: boolean;
  imageSyncConsent?: boolean;
  aiVisionConsent?: boolean;
  aiCreditsBalance?: number;
  aiCreditsBonusBalance?: number;
  aiCreditsPaidBalance?: number;
  aiCreditsBonusExpiresAt?: number | null;
  aiCreditsLifetimeEarned?: number;
  aiCreditsLifetimeSpent?: number;
  aiCreditPolicy?: {
    usageBased?: boolean;
    inputCreditsPerMillion?: number;
    outputCreditsPerMillion?: number;
    minRequestCredits?: number;
    maxReserveCredits?: number;
    freeInitialCredits?: number;
    trainingRewardPerImage?: number;
    trainingRewardRequiresReview?: boolean;
  };
};

type Envelope<T> = {
  success?: boolean;
  result?: T;
  error?: string;
  body?: string;
};

function endpoint() {
  return String(process.env.CELL_DIARY_WEB_DIARY_ENDPOINT || DEFAULT_WEB_DIARY_GATEWAY).trim();
}

export async function callWebDiary<T>(action: string, payload: Record<string, unknown> = {}, sessionToken?: string) {
  const url = endpoint();
  if (!url) throw new Error("WEB_DIARY_ENDPOINT_MISSING");
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    body: JSON.stringify({ action, ...(sessionToken ? { sessionToken } : {}), ...payload }),
  });
  let body = (await response.json()) as Envelope<T>;
  if (typeof body.body === "string") body = JSON.parse(body.body) as Envelope<T>;
  if (!response.ok || !body.success || body.result === undefined) {
    const error = new Error(body.error || `WEB_DIARY_HTTP_${response.status}`);
    Object.assign(error, { status: response.status });
    throw error;
  }
  return body.result;
}

export function safeErrorCode(error: unknown) {
  return error instanceof Error ? error.message : "WEB_DIARY_FAILED";
}
