import type { Cell, MediaAsset, RecordEntry, RepositoryState } from "../domain/models";
import { adaptLegacySnapshot, type LegacyPairSnapshot } from "./api/legacy-pair-adapter";

export type CloudTextSnapshot = LegacyPairSnapshot & {
  usage?: CloudSpaceUsage;
  syncPolicy?: {
    textSyncConsent?: boolean;
    imageSyncConsent?: boolean;
    aiVisionConsent?: boolean;
  };
};

export type CloudSpaceUsage = {
  usedBytes: number;
  quotaBytes: number;
  remainingBytes: number;
  plan: string;
  planActive: boolean;
  planExpiresAt?: number | null;
  textSyncConsent?: boolean;
  imageSyncConsent?: boolean;
  aiVisionConsent?: boolean;
  aiCreditsBalance?: number;
  aiCreditsLifetimeEarned?: number;
  aiCreditsLifetimeSpent?: number;
  aiCreditPolicy?: {
    textCost?: number;
    imageCostPerImage?: number;
    freeInitialCredits?: number;
    trainingRewardPerImage?: number;
  };
};

function mergeCell(local: Cell | undefined, remote: Cell) {
  if (!local) return remote;
  return {
    ...local,
    ...remote,
    labId: local.labId,
    coverAssetId: local.coverAssetId,
    visibility: local.visibility,
  };
}

function mergeRecord(local: RecordEntry | undefined, remote: RecordEntry) {
  if (!local) return remote;
  return {
    ...local,
    ...remote,
    mediaAssetIds: [...new Set([...(local.mediaAssetIds || []), ...(remote.mediaAssetIds || [])])],
    visibility: local.visibility,
  };
}

function mergeMediaAssets(local: MediaAsset[], remote: MediaAsset[]) {
  const remoteIds = new Set(remote.map((item) => item.id));
  return [...local.filter((item) => !remoteIds.has(item.id)), ...remote];
}

/**
 * Merge a cloud Cell/Record snapshot into the browser repository without
 * deleting browser-only entities. Pull is additive/replacing by stable ID;
 * absence from the cloud is never treated as a tombstone. Cloud image URLs
 * are refreshed when a new snapshot is pulled, while browser-local media IDs
 * are preserved on records that already exist locally.
 */
export function mergeCloudTextSnapshot(state: RepositoryState, snapshot: CloudTextSnapshot): RepositoryState {
  const adapted = adaptLegacySnapshot(snapshot, state.activeUserId);
  const localCells = new Map(state.cells.map((item) => [item.id, item]));
  const localRecords = new Map(state.records.map((item) => [item.id, item]));

  const remoteCellIds = new Set(adapted.cells.map((item) => item.id));
  const remoteRecordIds = new Set(adapted.records.map((item) => item.id));

  const cells = [
    ...state.cells.filter((item) => !remoteCellIds.has(item.id)),
    ...adapted.cells.map((item) => mergeCell(localCells.get(item.id), item)),
  ].sort((a, b) => b.updatedAt - a.updatedAt);

  const records = [
    ...state.records.filter((item) => !remoteRecordIds.has(item.id)),
    ...adapted.records.map((item) => mergeRecord(localRecords.get(item.id), item)),
  ].sort((a, b) => b.observedAt - a.observedAt);

  const mediaAssets = mergeMediaAssets(state.mediaAssets, adapted.mediaAssets);

  return { ...state, cells, records, mediaAssets, revision: state.revision + 1 };
}

function miniCell(cell: Cell) {
  return {
    id: cell.legacyId || cell.id,
    name: cell.cellLine,
    alias: cell.displayName,
    passage: cell.passage,
    condition: cell.condition,
    medium: cell.medium,
    experimentGroup: cell.experimentGroup,
    archived: cell.status === "archived",
    lastConfluence: cell.latestConfluence ?? null,
    lastScore: cell.status === "attention" ? "bad" : "good",
    createdAt: cell.createdAt,
    updatedAt: cell.updatedAt,
  };
}

function miniRecord(record: RecordEntry, cell: Cell | undefined) {
  return {
    id: record.legacyId || record.id,
    cellId: cell?.legacyId || cell?.id || record.cellId,
    cellName: cell?.cellLine || "",
    createdAt: record.observedAt,
    updatedAt: record.observedAt,
    confluence: record.confluence ?? null,
    passage: record.passage || cell?.passage || "",
    condition: cell?.condition || "",
    medium: cell?.medium || "",
    morphology: record.morphology || "",
    operation: record.operation || "",
    note: record.note || "",
    experimentGroup: cell?.experimentGroup || "",
  };
}

/**
 * Serialize only overlapping Cell/Record text fields. Browser image URLs,
 * mediaAssetIds, TIFF previews and cloud image metadata are intentionally
 * omitted so a text push can never clear or replace Mini Program images.
 */
export function buildMiniProgramTextSnapshot(state: RepositoryState) {
  const cellMap = new Map(state.cells.map((item) => [item.id, item]));
  return {
    cells: state.cells.map(miniCell),
    records: state.records.map((record) => miniRecord(record, cellMap.get(record.cellId))),
  };
}

export function bytesLabel(value: number) {
  const bytes = Math.max(0, Number(value || 0));
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}
