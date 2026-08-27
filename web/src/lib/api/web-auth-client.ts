import type { LegacyPairSnapshot } from "./legacy-pair-adapter";

export const DEFAULT_WEB_AUTH_GATEWAY =
  process.env.NEXT_PUBLIC_WEB_AUTH_GATEWAY_URL ??
  "https://cloud1-d7gshvnkrf026e713-1473379473.ap-shanghai.app.tcloudbase.com/webAuth";

interface RpcResponse<T> {
  success: boolean;
  result?: T;
  error?: string;
  body?: string;
}

export interface ScanLoginChallenge {
  challengeId: string;
  sessionToken: string;
  qrCodeUrl: string;
  expiresAt: number;
  envVersion?: string;
}

export interface ScanLoginPollResult {
  status: "pending" | "confirmed";
  linked?: boolean;
  expiresAt: number;
}

export class WebAuthError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
  ) {
    super(code);
    this.name = "WebAuthError";
  }
}

export class WebAuthClient {
  constructor(
    private readonly gatewayUrl = DEFAULT_WEB_AUTH_GATEWAY,
    private readonly fetcher: typeof fetch = fetch,
  ) {
    if (!gatewayUrl) throw new Error("WEB_AUTH_GATEWAY_REQUIRED");
  }

  private async call<T>(action: string, data: Record<string, unknown> = {}): Promise<T> {
    const response = await this.fetcher(this.gatewayUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({ action, ...data }),
    });
    let payload = (await response.json()) as RpcResponse<T>;
    if (typeof payload.body === "string") payload = JSON.parse(payload.body) as RpcResponse<T>;
    if (!response.ok || !payload.success || payload.result === undefined) {
      throw new WebAuthError(payload.error ?? `HTTP_${response.status}`, response.status);
    }
    return payload.result;
  }

  create(deviceId: string, deviceLabel: string, browserLabel: string) {
    return this.call<ScanLoginChallenge>("create", { deviceId, deviceLabel, browserLabel });
  }

  poll(challengeId: string, sessionToken: string) {
    return this.call<ScanLoginPollResult>("poll", { challengeId, sessionToken });
  }

  sessionStatus(sessionToken: string) {
    return this.call<{ linked: boolean; expiresAt: number | null; authMethod?: string | null }>("sessionStatus", { sessionToken });
  }

  snapshot(sessionToken: string) {
    return this.call<LegacyPairSnapshot>("snapshot", { sessionToken });
  }

  unlink(sessionToken: string) {
    return this.call<{ unlinked: boolean }>("unlink", { sessionToken });
  }
}
