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

  it("maps cloud image metadata and temporary URLs into web media assets", () => {
    const fileID = "cloud://env/cell-diary-images/user/record/0/test.jpg";
    const result = adaptLegacySnapshot(
      {
        cells: [{ id: "cell-1", name: "ARPE-19", createdAt: 10 }],
        records: [{ id: "record-1", cellId: "cell-1", cellName: "ARPE-19", createdAt: 20, operation: "观察", imageMeta: [{ cloudFileID: fileID, cloudSize: 1234 }] }],
        imageUrls: { [fileID]: "https://example.invalid/cloud-image.jpg" },
      },
      "user-stable",
    );
    expect(result.mediaAssets).toHaveLength(1);
    expect(result.mediaAssets[0]).toMatchObject({ id: `cloud:${fileID}`, ownerUserId: "user-stable", url: "https://example.invalid/cloud-image.jpg", kind: "microscope-image" });
    expect(result.records[0].mediaAssetIds).toEqual([`cloud:${fileID}`]);
  });
});
