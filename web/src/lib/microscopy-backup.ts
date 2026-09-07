import type { StoredMicroscopyRecord } from "./microscopy-records";

export const BACKUP_SCHEMA = "cell-diary-local-backup-v1";
export const MAX_BACKUP_BYTES = 300 * 1024 * 1024;

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function isRecord(value: unknown): value is StoredMicroscopyRecord {
  if (!object(value)) return false;
  if (!["id", "cellName", "operation", "observedAt", "note"].every((key) => typeof value[key] === "string")) return false;
  if (!value.id || !value.cellName || !Number.isFinite(value.createdAt)) return false;
  if (!Array.isArray(value.assets)) return false;
  return value.assets.every((asset) => object(asset) &&
    ["id", "name", "mime", "previewDataUrl"].every((key) => typeof asset[key] === "string") &&
    typeof asset.isTiff === "boolean" &&
    ["size", "width", "height"].every((key) => typeof asset[key] === "number" && Number.isFinite(asset[key]) && (asset[key] as number) >= 0) &&
    /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(asset.previewDataUrl as string));
}

export function serializeBackup(records: StoredMicroscopyRecord[]) {
  const raw = JSON.stringify({ schema: BACKUP_SCHEMA, exportedAt: new Date().toISOString(), includesOriginalFiles: false, records });
  if (new TextEncoder().encode(raw).length > MAX_BACKUP_BYTES) throw new Error("备份超过 300 MB，请分批导出记录。");
  return raw;
}

export function parseBackup(raw: string): StoredMicroscopyRecord[] {
  if (new TextEncoder().encode(raw).length > MAX_BACKUP_BYTES) throw new Error("备份超过 300 MB，请分批恢复。");
  const value: unknown = JSON.parse(raw);
  if (!object(value) || !(value.schema === BACKUP_SCHEMA || (value.schema === "cell-diary-microscopy-backup-v1" && value.schemaVersion === 1)) || !Array.isArray(value.records) || !value.records.every(isRecord)) {
    throw new Error("不是可恢复的显微日记备份；旧版图片信息 JSON 不包含记录与预览。");
  }
  if (value.records.some((record) => record.schemaVersion != null && record.schemaVersion !== 1)) throw new Error("暂不支持此记录版本，请保留原备份。");
  if (new Set(value.records.map((record) => record.id)).size !== value.records.length) throw new Error("备份包含重复记录 ID，请检查文件。");
  return value.records;
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (object(value)) return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
  return JSON.stringify(value);
}

// Reject a conflicting batch before any writes; never replace a newer local edit.
export function planRestore(existing: StoredMicroscopyRecord[], incoming: StoredMicroscopyRecord[]) {
  const byId = new Map(existing.map((record) => [record.id, record]));
  const additions: StoredMicroscopyRecord[] = [];
  for (const record of incoming) {
    const old = byId.get(record.id);
    if (old && canonical(old) !== canonical(record)) throw new Error("发现同 ID 的不同记录，未恢复任何内容。请保留两份备份后处理冲突。");
    if (!old) additions.push(record);
  }
  return additions;
}
