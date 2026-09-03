import { describe, expect, it } from "vitest";
import { loadRepository, saveRepository, type StorageLike } from "./repository";
import { createCommunityPost } from "./mutations";
import { createSeedState } from "./seed";

class MemoryStorage implements StorageLike {
  values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

describe("community repository compatibility", () => {
  it("loads old schema-v1 states that do not have community arrays", () => {
    const storage = new MemoryStorage();
    const oldState = createSeedState();
    saveRepository(storage, oldState);
    const loaded = loadRepository(storage);
    expect(loaded.source).toBe("storage");
    expect(loaded.state.communityPosts).toBeUndefined();
  });

  it("round-trips new optional community data without changing the storage schema", () => {
    const storage = new MemoryStorage();
    const next = createCommunityPost(createSeedState(), {
      kind: "experience",
      title: "经验",
      body: "一条可迁移的经验记录",
      visibility: "lab",
    }, 3000);
    saveRepository(storage, next);
    const loaded = loadRepository(storage);
    expect(loaded.state.schemaVersion).toBe(1);
    expect(loaded.state.communityPosts?.[0]?.id).toBe("community-post-3000");
  });
});
