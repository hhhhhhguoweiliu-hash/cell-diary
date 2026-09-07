import { createSeedState } from "./seed";
import type { RepositoryState } from "./models";

export const STORAGE_KEY = "microdiary.web.repository.v1";

interface RepositoryEnvelope {
  schemaVersion: 1;
  revision: number;
  savedAt: number;
  data: RepositoryState;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface LoadResult {
  state: RepositoryState;
  source: "seed" | "storage" | "recovered" | "legacy";
}

function isRepositoryState(value: unknown): value is RepositoryState {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<RepositoryState>;
  return (
    candidate.schemaVersion === 1 &&
    typeof candidate.revision === "number" &&
    typeof candidate.activeUserId === "string" &&
    Array.isArray(candidate.users) &&
    Array.isArray(candidate.cells) &&
    Array.isArray(candidate.records) &&
    Array.isArray(candidate.helpCases) &&
    Array.isArray(candidate.shareGrants)
  );
}

export function loadRepository(storage: StorageLike): LoadResult {
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) return { state: createSeedState(), source: "seed" };
  try {
    const envelope = JSON.parse(raw) as Partial<RepositoryEnvelope>;
    if (envelope.schemaVersion !== 1 || !isRepositoryState(envelope.data)) {
      return { state: createSeedState(), source: "recovered" };
    }
    // Keep the original bytes, including user edits, for export and recovery.
    if (envelope.data.users.some((user) => user.id === "user-liu")) {
      return { state: createSeedState(), source: "legacy" };
    }
    return { state: envelope.data, source: "storage" };
  } catch {
    return { state: createSeedState(), source: "recovered" };
  }
}

export function saveRepository(storage: StorageLike, state: RepositoryState) {
  const source = loadRepository(storage).source;
  if (source === "legacy" || source === "recovered") {
    throw new Error("旧版数据已保留，请先导出并完成恢复；当前不会覆盖原数据。");
  }
  const envelope: RepositoryEnvelope = {
    schemaVersion: 1,
    revision: state.revision,
    savedAt: Date.now(),
    data: state,
  };
  storage.setItem(STORAGE_KEY, JSON.stringify(envelope));
}

export function resetRepository(storage: StorageLike) {
  if (storage.getItem(STORAGE_KEY)) throw new Error("请先备份；不能重置已有数据。");
  return createSeedState();
}
