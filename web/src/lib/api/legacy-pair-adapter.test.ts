import { describe, expect, it } from "vitest";
import { adaptLegacySnapshot } from "./legacy-pair-adapter";

describe("legacy snapshot adapter", () => {
  it("preserves legacy ids and never promotes OPENID to userId", () => {
    const result = adaptLegacySnapshot(
      { cells: [{ id: "cell-old", name: "ARPE-19", createdAt: 10 }], records: [{ id: "record-old", cellId: "cell-old", createdAt: 20, operation: "传代" }] },
      "user-stable",
    );
    expect(result.cells[0]).toMatchObject({ id: "cell-old", legacyId: "cell-old", ownerUserId: "user-stable", visibility: "private" });
    expect(result.records[0]).toMatchObject({ id: "record-old", legacyId: "record-old", authorUserId: "user-stable", kind: "passage" });
  });

  it("turns uploaded cloud images into web media assets", () => {
    const result = adaptLegacySnapshot(
      {
        cells: [{ id: "cell-old", name: "ARPE-19", createdAt: 10 }],
        records: [{
          id: "record-old",
          cellId: "cell-old",
          createdAt: 20,
          operation: "观察拍照",
          imageMeta: [{ cloudFileID: "cloud://image-1" }],
        }],
        imageUrls: { "cloud://image-1": "https://temp.example/image.jpg" },
      },
      "user-stable",
    );
    expect(result.mediaAssets).toHaveLength(1);
    expect(result.mediaAssets[0].url).toBe("https://temp.example/image.jpg");
    expect(result.records[0].mediaAssetIds).toEqual(["media-record-old-0"]);
    expect(result.cells[0].coverAssetId).toBe("media-record-old-0");
  });
});
