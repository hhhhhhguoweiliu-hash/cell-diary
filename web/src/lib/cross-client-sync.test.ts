import { describe, expect, it } from "vitest";
import { createSeedState } from "../domain/seed";
import { buildMiniProgramTextSnapshot, mergeCloudTextSnapshot } from "./cross-client-sync";

describe("cross-client text sync", () => {
  it("imports cloud Cell/Record text without deleting browser-only entities", () => {
    const state = createSeedState();
    const next = mergeCloudTextSnapshot(state, {
      cells: [{
        id: "cell_remote_1", name: "ARPE-19", alias: "缺氧组", passage: "12", condition: "1% O2", medium: "DMEM/F12",
        experimentGroup: "Hypoxia", archived: false, lastConfluence: 70, lastScore: "good", createdAt: 10, updatedAt: 20,
      }],
      records: [{
        id: "rec_remote_1", cellId: "cell_remote_1", cellName: "ARPE-19", passage: "12", confluence: 70,
        morphology: "铺展", operation: "观察/拍照", note: "云端文字", createdAt: 30, updatedAt: 31,
      }],
    });
    expect(next.cells).toHaveLength(1);
    expect(next.cells[0].id).toBe("cell_remote_1");
    expect(next.cells[0].displayName).toBe("缺氧组");
    expect(next.records).toHaveLength(1);
    expect(next.records[0].note).toBe("云端文字");
    expect(next.revision).toBe(state.revision + 1);
  });

  it("pushes only text-compatible fields and never browser media URLs", () => {
    const state = mergeCloudTextSnapshot(createSeedState(), {
      cells: [{ id: "cell_1", name: "ARPE-19", alias: "A", passage: "2", condition: "常氧", medium: "M", experimentGroup: "G", createdAt: 1, updatedAt: 2 }],
      records: [{ id: "rec_1", cellId: "cell_1", operation: "换液", note: "note", morphology: "正常", createdAt: 3 }],
    });
    const payload = buildMiniProgramTextSnapshot(state);
    expect(payload.cells[0].id).toBe("cell_1");
    expect(payload.records[0].id).toBe("rec_1");
    expect(JSON.stringify(payload)).not.toContain("blob:");
    expect(JSON.stringify(payload)).not.toContain("data:image");
    expect(payload.records[0].imageMeta).toEqual([]);
  });
});
