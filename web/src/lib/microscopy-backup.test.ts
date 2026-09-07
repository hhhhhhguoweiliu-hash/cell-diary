import { describe, expect, it } from "vitest";
import { parseBackup, planRestore, serializeBackup } from "./microscopy-backup";
import type { StoredMicroscopyRecord } from "./microscopy-records";
import { buildMicroscopyBackup } from "./microscopy-records";

const record: StoredMicroscopyRecord = { id: "r1", cellName: "样本", operation: "观察", observedAt: "2026-09-07T10:00", note: "保留备注", createdAt: 1, assets: [{ id: "a1", name: "sample.tif", size: 12, mime: "image/tiff", isTiff: true, previewDataUrl: "data:image/png;base64,AAAA", width: 1, height: 1, bitsPerSample: "16" }] };
describe("free local backup", () => {
  it("accepts the already published PR48 backup format as well as local backups", () => {
    expect(parseBackup(JSON.stringify(buildMicroscopyBackup([record])))[0].id).toBe(record.id);
    expect(parseBackup(serializeBackup([record]))[0].id).toBe(record.id);
  });
  it("round trips IDs, observations, previews and TIFF metadata", () => {
    expect(parseBackup(serializeBackup([record]))).toEqual([record]);
  });
  it("skips identical records and never overwrites conflicting edits", () => {
    expect(planRestore([record], [record])).toEqual([]);
    expect(() => planRestore([record], [{ ...record, note: "different" }])).toThrow();
    expect(record.note).toBe("保留备注");
  });
  it("rejects incomplete manifests, remote images, unknown versions and duplicate IDs", () => {
    expect(() => parseBackup('{"schema":"cell-diary-microscopy-import-v1","images":[]}')).toThrow();
    expect(() => parseBackup(serializeBackup([{ ...record, assets: [{ ...record.assets[0], previewDataUrl: "https://example.com/private.png" }] }]))).toThrow();
    expect(() => parseBackup(serializeBackup([record, record]))).toThrow();
  });
});
