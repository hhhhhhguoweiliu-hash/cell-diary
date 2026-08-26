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
  source: "seed" | "storage" | "recovered";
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
    return { state: envelope.data, source: "storage" };
  } catch {
    return { state: createSeedState(), source: "recovered" };
  }
}

export function saveRepository(storage: StorageLike, state: RepositoryState) {
  const envelope: RepositoryEnvelope = {
    schemaVersion: 1,
    revision: state.revision,
    savedAt: Date.now(),
    data: state,
  };
  storage.setItem(STORAGE_KEY, JSON.stringify(envelope));
}

export function resetRepository(storage: StorageLike) {
  storage.removeItem(STORAGE_KEY);
  return createSeedState();
}
