import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  MICROSCOPY_BACKUP_SCHEMA,
  MICROSCOPY_DB_NAME,
  MICROSCOPY_DB_VERSION,
  MICROSCOPY_STORE_NAME,
  buildMicroscopyBackup,
  createMicroscopyAssetId,
  createMicroscopyRecordId,
  normalizeMicroscopyRecord,
  parseMicroscopyBackup,
  applyMicroscopyEdit,
  filterMicroscopyRecords,
} from "./microscopy-records";

const sampleRecord = {
  id: "micro_123_abc123",
  cellName: "ARPE-19 · 缺氧组",
  operation: "观察/拍照",
  observedAt: "2026-09-03T20:00",
  note: "状态良好",
  createdAt: 123,
  assets: [{
    id: "micro_asset_123_0_abcde",
    name: "sample.tiff",
    size: 2048,
    mime: "image/tiff",
    isTiff: true,
    previewDataUrl: "data:image/png;base64,AAAA",
    width: 1024,
    height: 768,
    pageCount: 1,
    bitsPerSample: "16",
  }],
};

describe("microscopy local record helpers", () => {
  it("edits metadata without changing IDs, creation time or image payloads", () => {
    const original = normalizeMicroscopyRecord(sampleRecord);
    const next = applyMicroscopyEdit(original, { cellName: " 样本 B ", operation: "换液", observedAt: "2026-09-01T10:00", note: "复查" }, 500);
    expect(next.id).toBe(original.id);
    expect(next.createdAt).toBe(original.createdAt);
    expect(next.assets).toBe(original.assets);
    expect(next.updatedAt).toBe(500);
    expect(original.cellName).toBe(sampleRecord.cellName);
    expect(() => applyMicroscopyEdit(original, { ...next, cellName: " " })).toThrow();
    expect(() => applyMicroscopyEdit(original, { ...next, observedAt: "invalid" })).toThrow();
  });

  it("combines search with exact sample filtering and sorts by observation time", () => {
    const first = normalizeMicroscopyRecord(sampleRecord);
    const earlier = { ...first, id: "earlier", createdAt: 9999, observedAt: "2026-09-01T10:00", note: "repeat" };
    expect(filterMicroscopyRecords([earlier, first]).map((row) => row.id)).toEqual([first.id, "earlier"]);
    expect(filterMicroscopyRecords([earlier, first], "SAMPLE.TIFF repeat", first.cellName).map((row) => row.id)).toEqual(["earlier"]);
    expect(filterMicroscopyRecords([first], "", "missing")).toEqual([]);
  });

  it("keeps additive record and asset fields through normalization", () => {
    const normalized = normalizeMicroscopyRecord({ ...sampleRecord, futureField: "retain", assets: [{ ...sampleRecord.assets[0], futureAssetField: "retain" }] });
    expect(normalized).toHaveProperty("futureField", "retain");
    expect(normalized.assets[0]).toHaveProperty("futureAssetField", "retain");
  });
  it("keeps the public beta IndexedDB identity stable", () => {
    expect(MICROSCOPY_DB_NAME).toBe("cell-diary-web");
    expect(MICROSCOPY_STORE_NAME).toBe("microscopyRecords");
    expect(MICROSCOPY_DB_VERSION).toBe(1);
  });

  it("creates namespaced record ids", () => {
    expect(createMicroscopyRecordId(123)).toMatch(/^micro_123_/);
  });

  it("creates namespaced asset ids with index", () => {
    expect(createMicroscopyAssetId(2, 456)).toMatch(/^micro_asset_456_2_/);
  });

  it("upgrades legacy v1 rows without deleting their ids or previews", () => {
    const normalized = normalizeMicroscopyRecord(sampleRecord);
    expect(normalized.schemaVersion).toBe(1);
    expect(normalized.id).toBe(sampleRecord.id);
    expect(normalized.assets[0].previewDataUrl).toBe(sampleRecord.assets[0].previewDataUrl);
  });

  it("exports and parses a complete local backup including previews", () => {
    const backup = buildMicroscopyBackup([sampleRecord], "2026-09-03T12:00:00.000Z");
    expect(backup.schema).toBe(MICROSCOPY_BACKUP_SCHEMA);
    expect(backup.recordCount).toBe(1);
    expect(backup.records[0].assets[0].previewDataUrl).toContain("data:image/png");
    expect(parseMicroscopyBackup(backup)[0].id).toBe(sampleRecord.id);
  });

  it("rejects an unknown backup schema instead of guessing", () => {
    expect(() => parseMicroscopyBackup({ schema: "other", schemaVersion: 1, records: [] })).toThrow(/不是当前版本支持/);
  });

  it("forbids destructive IndexedDB migration primitives", () => {
    const source = fs.readFileSync(fileURLToPath(new URL("./microscopy-records.ts", import.meta.url)), "utf8");
    expect(source).not.toContain("deleteObjectStore(");
    expect(source).not.toContain("deleteDatabase(");
  });
});
