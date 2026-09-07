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
    expect(result.state.cells).toEqual([]);
    expect(() => saveRepository(storage, result.state)).toThrow();
    expect(storage.getItem(STORAGE_KEY)).toContain('99');
  });

  it("starts without developer records or identity", () => {
    const state = loadRepository(new MemoryStorage()).state;
    expect(state.cells).toEqual([]);
    expect(state.records).toEqual([]);
    expect(state.users.map((user) => user.id)).toEqual(["local-user"]);
  });

  it("preserves legacy user edits byte-for-byte without rendering the development identity", () => {
    const storage = new MemoryStorage();
    const state = createSeedState();
    state.users.push({ id: "user-liu", displayName: "legacy", avatarInitials: "x", roleLabel: "test" });
    const raw = JSON.stringify({ schemaVersion: 1, data: state, userNote: "keep this" });
    storage.setItem(STORAGE_KEY, raw);
    expect(loadRepository(storage).source).toBe("legacy");
    expect(loadRepository(storage).state.users).toHaveLength(1);
    expect(() => saveRepository(storage, createSeedState())).toThrow();
    expect(storage.getItem(STORAGE_KEY)).toBe(raw);
  });
});
