import { describe, expect, it } from "vitest";
import { loadRepository, saveRepository, STORAGE_KEY, type StorageLike } from "./repository";
import { createSeedState } from "./seed";

class MemoryStorage implements StorageLike {
  values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

describe("versioned repository", () => {
  it("round-trips a schema v1 envelope", () => {
    const storage = new MemoryStorage();
    const state = createSeedState();
    saveRepository(storage, state);
    expect(loadRepository(storage)).toEqual({ state, source: "storage" });
  });

  it("fails closed to seed for unknown schema versions", () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, JSON.stringify({ schemaVersion: 99, data: { cells: [] } }));
    const result = loadRepository(storage);
    expect(result.source).toBe("recovered");
    expect(result.state.cells.length).toBeGreaterThan(0);
  });
});
