import { describe, expect, it } from "vitest";
import { createMicroscopyAssetId, createMicroscopyRecordId } from "./microscopy-records";

describe("microscopy local record helpers", () => {
  it("creates namespaced record ids", () => {
    expect(createMicroscopyRecordId(123)).toMatch(/^micro_123_/);
  });

  it("creates namespaced asset ids with index", () => {
    expect(createMicroscopyAssetId(2, 456)).toMatch(/^micro_asset_456_2_/);
  });
});
