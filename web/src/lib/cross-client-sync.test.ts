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

  it("imports synced cloud images into records while preserving browser-local media", () => {
    const fileID = "cloud://env/record-1/image.jpg";
    const state = createSeedState();
    state.mediaAssets = [{ id: "local-asset", ownerUserId: state.activeUserId, kind: "microscope-image", url: "/local.jpg", alt: "local", width: 100, height: 100, capturedAt: 1 }];
    state.cells = [{ id: "cell-1", ownerUserId: state.activeUserId, diaryId: "diary-cell-1", displayName: "A", cellLine: "ARPE-19", passage: "1", condition: "常氧", medium: "M", experimentGroup: "G", status: "active", visibility: "private", createdAt: 1, updatedAt: 1 }];
    state.records = [{ id: "record-1", cellId: "cell-1", authorUserId: state.activeUserId, kind: "observation", observedAt: 2, passage: "1", morphology: "正常", operation: "观察", note: "local", mediaAssetIds: ["local-asset"], visibility: "private" }];

    const next = mergeCloudTextSnapshot(state, {
      cells: [{ id: "cell-1", name: "ARPE-19", alias: "A", passage: "1", condition: "常氧", medium: "M", experimentGroup: "G", createdAt: 1, updatedAt: 3 }],
      records: [{ id: "record-1", cellId: "cell-1", cellName: "ARPE-19", operation: "观察", note: "cloud", morphology: "正常", createdAt: 2, imageMeta: [{ cloudFileID: fileID }] }],
      imageUrls: { [fileID]: "https://example.invalid/cloud.jpg" },
    });

    expect(next.records[0].mediaAssetIds).toEqual(["local-asset", `cloud:${fileID}`]);
    expect(next.mediaAssets.find((asset) => asset.id === `cloud:${fileID}`)?.url).toBe("https://example.invalid/cloud.jpg");
  });

  it("pushes only text-compatible fields and never browser media URLs", () => {
    const state = mergeCloudTextSnapshot(createSeedState(), {
      cells: [{ id: "cell_1", name: "ARPE-19", alias: "A", passage: "2", condition: "常氧", medium: "M", experimentGroup: "G", createdAt: 1, updatedAt: 2 }],
      records: [{ id: "rec_1", cellId: "cell_1", operation: "换液", note: "note", morphology: "正常", createdAt: 3 }],
    });
    const payload = buildMiniProgramTextSnapshot(state);
    expect(payload.cells[0].id).toBe("cell_1");
    expect(payload.records[0].id).toBe("rec_1");
    expect(payload.records[0].note).toBe("note");
    expect(JSON.stringify(payload)).not.toContain("blob:");
    expect(JSON.stringify(payload)).not.toContain("data:image");
    expect("imageMeta" in payload.records[0]).toBe(false);
    expect("mediaAssetIds" in payload.records[0]).toBe(false);
  });
});
