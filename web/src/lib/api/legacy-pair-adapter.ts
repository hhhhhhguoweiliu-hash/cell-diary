import type { Cell, MediaAsset, RecordEntry, RepositoryData } from "@/domain/models";

export class LegacyGatewayError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
  ) {
    super(code);
    this.name = "LegacyGatewayError";
  }
}

interface LegacyRpcResponse<T> {
  success: boolean;
  result?: T;
  error?: string;
  body?: string;
}

export interface LegacyPairSession {
  sessionToken: string;
  expiresAt: number;
}

export interface LegacyPairSnapshot {
  cells: Array<Record<string, unknown>>;
  records: Array<Record<string, unknown>>;
  imageUrls?: Record<string, string>;
}

export interface LegacyPairFallback {
  redeemPairCode(code: string, deviceId: string): Promise<LegacyPairSession>;
  status(sessionToken: string, deviceId: string): Promise<{ linked: boolean; expiresAt?: number }>;
  unlink(sessionToken: string, deviceId: string): Promise<void>;
  snapshot(sessionToken: string, deviceId: string): Promise<LegacyPairSnapshot>;
}

export class LegacyPairFallbackAdapter implements LegacyPairFallback {
  constructor(
    private readonly gatewayUrl: string,
    private readonly fetcher: typeof fetch = fetch,
  ) {
    if (!gatewayUrl) throw new Error("LEGACY_GATEWAY_URL_REQUIRED");
  }

  private async call<T>(action: string, data: Record<string, unknown>): Promise<T> {
    const response = await this.fetcher(this.gatewayUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
      body: JSON.stringify({ action, deviceLabel: "Web fallback", ...data }),
    });
    let payload = (await response.json()) as LegacyRpcResponse<T>;
    if (typeof payload.body === "string") payload = JSON.parse(payload.body) as LegacyRpcResponse<T>;
    if (!response.ok || !payload.success || !payload.result) {
      throw new LegacyGatewayError(payload.error ?? `HTTP_${response.status}`, response.status);
    }
    return payload.result;
  }

  redeemPairCode(code: string, deviceId: string) {
    if (!/^\d{6}$/.test(code)) return Promise.reject(new LegacyGatewayError("PAIR_CODE_INVALID", 400));
    return this.call<LegacyPairSession>("redeemPairCode", { code, deviceId });
  }

  status(sessionToken: string, deviceId: string) {
    return this.call<{ linked: boolean; expiresAt?: number }>("status", { sessionToken, deviceId });
  }

  async unlink(sessionToken: string, deviceId: string) {
    await this.call<{ unlinked: boolean }>("unlink", { sessionToken, deviceId });
  }

  snapshot(sessionToken: string, deviceId: string) {
    return this.call<LegacyPairSnapshot>("snapshot", { sessionToken, deviceId });
  }
}

function text(value: unknown, fallback = "") {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function integer(value: unknown, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.trunc(number) : fallback;
}

function imageMeta(raw: Record<string, unknown>) {
  return Array.isArray(raw.imageMeta) ? raw.imageMeta as Array<Record<string, unknown>> : [];
}

export function adaptLegacySnapshot(
  snapshot: LegacyPairSnapshot,
  stableUserId: string,
): Pick<RepositoryData, "cells" | "records" | "mediaAssets"> {
  const mediaAssets: MediaAsset[] = [];
  const records: RecordEntry[] = snapshot.records.map((raw, index) => {
    const legacyId = text(raw.id, `legacy-record-${index}`);
    const observedAt = integer(raw.createdAt);
    const operation = text(raw.operation, "观察");
    const mediaAssetIds: string[] = [];

    imageMeta(raw).forEach((item, imageIndex) => {
      const fileID = text(item.cloudFileID);
      const url = fileID ? text(snapshot.imageUrls?.[fileID]) : "";
      if (!url) return;
      const assetId = `media-${legacyId}-${imageIndex}`;
      mediaAssetIds.push(assetId);
      mediaAssets.push({
        id: assetId,
        ownerUserId: stableUserId,
        kind: "microscope-image",
        url,
        alt: `${text(raw.morphology, "显微记录")} · 图 ${imageIndex + 1}`,
        width: 1200,
        height: 900,
        capturedAt: observedAt,
      });
    });

    return {
      id: legacyId,
      legacyId,
      cellId: text(raw.cellId),
      authorUserId: stableUserId,
      kind: operation.includes("传代") ? "passage" : operation.includes("换液") ? "medium-change" : operation.includes("处理") ? "treatment" : "observation",
      observedAt,
      passage: text(raw.passage, ""),
      confluence: raw.confluence == null ? undefined : integer(raw.confluence),
      morphology: text(raw.morphology, "未记录"),
      operation,
      note: text(raw.note),
      mediaAssetIds,
      visibility: "private",
    };
  });

  const latestAssetByCell = new Map<string, string>();
  [...records]
    .sort((a, b) => a.observedAt - b.observedAt)
    .forEach((record) => {
      const last = record.mediaAssetIds.at(-1);
      if (last) latestAssetByCell.set(record.cellId, last);
    });

  const cells: Cell[] = snapshot.cells.map((raw, index) => {
    const legacyId = text(raw.id, `legacy-cell-${index}`);
    return {
      id: legacyId,
      legacyId,
      ownerUserId: stableUserId,
      diaryId: `diary-${legacyId}`,
      displayName: text(raw.alias, text(raw.name, "未命名 Cell")),
      cellLine: text(raw.name, "未填写"),
      passage: text(raw.passage, ""),
      condition: text(raw.condition, "未填写"),
      medium: text(raw.medium, "未填写"),
      experimentGroup: text(raw.experimentGroup, "未分组"),
      status: raw.archived ? "archived" : raw.lastScore === "bad" ? "attention" : "active",
      visibility: "private",
      latestConfluence: raw.lastConfluence == null ? undefined : integer(raw.lastConfluence),
      coverAssetId: latestAssetByCell.get(legacyId),
      createdAt: integer(raw.createdAt),
      updatedAt: integer(raw.updatedAt, integer(raw.createdAt)),
    };
  });

  return { cells, records, mediaAssets };
}
