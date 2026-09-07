import { parseBackup, planRestore } from "./microscopy-backup";

export interface StoredMicroscopyAsset {
  id: string;
  name: string;
  size: number;
  mime: string;
  isTiff: boolean;
  previewDataUrl: string;
  width: number;
  height: number;
  pageCount?: number;
  bitsPerSample?: string;
  compression?: number;
  compressionText?: string;
  samplesPerPixel?: number;
}

export interface StoredMicroscopyRecord {
  id: string;
  schemaVersion?: 1;
  cellName: string;
  operation: string;
  observedAt: string;
  note: string;
  createdAt: number;
  updatedAt?: number;
  assets: StoredMicroscopyAsset[];
}

export interface MicroscopyBackupEnvelope {
  schema: typeof MICROSCOPY_BACKUP_SCHEMA;
  schemaVersion: 1;
  exportedAt: string;
  recordCount: number;
  records: StoredMicroscopyRecord[];
}

// Compatibility contract for the public beta. Do not rename these constants or
// delete their store during a normal website upgrade. Future schema changes must
// migrate in place so records created by early users remain readable.
export const MICROSCOPY_DB_NAME = "cell-diary-web";
export const MICROSCOPY_STORE_NAME = "microscopyRecords";
export const MICROSCOPY_DB_VERSION = 1;
export const MICROSCOPY_RECORD_SCHEMA_VERSION = 1 as const;
export const MICROSCOPY_BACKUP_SCHEMA = "cell-diary-microscopy-backup-v1" as const;

function objectValue(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${label}格式无效`);
  return value as Record<string, unknown>;
}

function requiredString(value: unknown, label: string) {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${label}缺失`);
  return value;
}

function optionalString(value: unknown) {
  return typeof value === "string" ? value : "";
}

function finiteNumber(value: unknown, label: string) {
  const number = Number(value);
  if (!Number.isFinite(number)) throw new Error(`${label}无效`);
  return number;
}

function normalizeAsset(value: unknown): StoredMicroscopyAsset {
  const asset = objectValue(value, "图片记录");
  return {
    ...asset,
    id: requiredString(asset.id, "图片 ID"),
    name: requiredString(asset.name, "图片名称"),
    size: finiteNumber(asset.size, "图片大小"),
    mime: optionalString(asset.mime) || "image/*",
    isTiff: Boolean(asset.isTiff),
    previewDataUrl: requiredString(asset.previewDataUrl, "图片预览"),
    width: finiteNumber(asset.width, "图片宽度"),
    height: finiteNumber(asset.height, "图片高度"),
    pageCount: asset.pageCount == null ? undefined : finiteNumber(asset.pageCount, "TIFF 页数"),
    bitsPerSample: asset.bitsPerSample == null ? undefined : String(asset.bitsPerSample),
    compression: asset.compression == null ? undefined : finiteNumber(asset.compression, "TIFF 压缩方式"),
    compressionText: asset.compressionText == null ? undefined : String(asset.compressionText),
    samplesPerPixel: asset.samplesPerPixel == null ? undefined : finiteNumber(asset.samplesPerPixel, "TIFF 通道数"),
  };
}

export function normalizeMicroscopyRecord(value: unknown): StoredMicroscopyRecord {
  const record = objectValue(value, "显微记录");
  if (!Array.isArray(record.assets)) throw new Error("显微记录图片列表无效");
  const schemaVersion = record.schemaVersion == null ? MICROSCOPY_RECORD_SCHEMA_VERSION : Number(record.schemaVersion);
  if (schemaVersion !== MICROSCOPY_RECORD_SCHEMA_VERSION) throw new Error(`暂不支持显微记录版本 ${schemaVersion}`);
  return {
    ...record,
    id: requiredString(record.id, "记录 ID"),
    schemaVersion: MICROSCOPY_RECORD_SCHEMA_VERSION,
    cellName: requiredString(record.cellName, "细胞/样本名称"),
    operation: optionalString(record.operation) || "观察/拍照",
    observedAt: requiredString(record.observedAt, "观察时间"),
    note: optionalString(record.note),
    createdAt: finiteNumber(record.createdAt, "创建时间"),
    ...(record.updatedAt == null ? {} : { updatedAt: finiteNumber(record.updatedAt, "修改时间") }),
    assets: record.assets.map(normalizeAsset),
  };
}

function upgradeDb(db: IDBDatabase) {
  // Version 1 only creates the store when it does not exist. No normal upgrade
  // path may delete the database/store; future versions should add or migrate.
  if (!db.objectStoreNames.contains(MICROSCOPY_STORE_NAME)) {
    db.createObjectStore(MICROSCOPY_STORE_NAME, { keyPath: "id" });
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("当前浏览器不支持本地记录数据库"));
      return;
    }
    const request = indexedDB.open(MICROSCOPY_DB_NAME, MICROSCOPY_DB_VERSION);
    request.onupgradeneeded = () => upgradeDb(request.result);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("无法打开本地记录数据库"));
    request.onblocked = () => reject(new Error("本地记录数据库正在被另一个页面占用，请关闭旧页面后重试"));
  });
}

async function putRecords(records: StoredMicroscopyRecord[]) {
  if (!records.length) return 0;
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MICROSCOPY_STORE_NAME, "readwrite");
      const store = tx.objectStore(MICROSCOPY_STORE_NAME);
      records.forEach((record) => store.put(record));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("保存记录失败"));
      tx.onabort = () => reject(tx.error ?? new Error("保存记录被中止"));
    });
    return records.length;
  } finally {
    db.close();
  }
}

export async function saveMicroscopyRecord(record: StoredMicroscopyRecord) {
  await putRecords([normalizeMicroscopyRecord(record)]);
}

export async function listMicroscopyRecords(): Promise<StoredMicroscopyRecord[]> {
  const db = await openDb();
  try {
    const records = await new Promise<unknown[]>((resolve, reject) => {
      const tx = db.transaction(MICROSCOPY_STORE_NAME, "readonly");
      const request = tx.objectStore(MICROSCOPY_STORE_NAME).getAll();
      request.onsuccess = () => resolve((request.result as unknown[]) ?? []);
      request.onerror = () => reject(request.error ?? new Error("读取记录失败"));
    });
    return records.map(normalizeMicroscopyRecord).sort((a, b) => b.createdAt - a.createdAt);
  } finally {
    db.close();
  }
}

export async function deleteMicroscopyRecord(id: string) {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MICROSCOPY_STORE_NAME, "readwrite");
      tx.objectStore(MICROSCOPY_STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("删除记录失败"));
    });
  } finally {
    db.close();
  }
}

export function buildMicroscopyBackup(records: StoredMicroscopyRecord[], exportedAt = new Date().toISOString()): MicroscopyBackupEnvelope {
  const normalized = records.map(normalizeMicroscopyRecord);
  return {
    schema: MICROSCOPY_BACKUP_SCHEMA,
    schemaVersion: 1,
    exportedAt,
    recordCount: normalized.length,
    records: normalized,
  };
}

export function parseMicroscopyBackup(value: unknown): StoredMicroscopyRecord[] {
  const backup = objectValue(value, "备份文件");
  if (backup.schema !== MICROSCOPY_BACKUP_SCHEMA || Number(backup.schemaVersion) !== 1) {
    throw new Error("这不是当前版本支持的显微日记本地备份");
  }
  if (!Array.isArray(backup.records)) throw new Error("备份中的记录列表无效");
  return backup.records.map(normalizeMicroscopyRecord);
}

export async function importMicroscopyBackupText(text: string) {
  return restoreMicroscopyRecords(parseBackup(text));
}

export function createMicroscopyRecordId(now = Date.now()) {
  return `micro_${now}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function restoreMicroscopyRecords(incoming: StoredMicroscopyRecord[]) {
  const db = await openDb();
  try {
    return await new Promise<number>((resolve, reject) => {
      const tx = db.transaction(MICROSCOPY_STORE_NAME, "readwrite");
      const target = tx.objectStore(MICROSCOPY_STORE_NAME);
      let count = 0;
      let failure: unknown;
      const request = target.getAll();
      request.onsuccess = () => {
        try {
          const additions = planRestore(request.result.map(normalizeMicroscopyRecord), incoming.map(normalizeMicroscopyRecord));
          count = additions.length;
          additions.forEach((record) => target.add(record));
        } catch (error) { failure = error; tx.abort(); }
      };
      tx.oncomplete = () => resolve(count);
      tx.onabort = () => reject(failure ?? tx.error ?? new Error("恢复失败，未写入任何记录。"));
      tx.onerror = () => reject(tx.error ?? new Error("恢复失败，未写入任何记录。"));
    });
  } finally { db.close(); }
}

export function createMicroscopyAssetId(index: number, now = Date.now()) {
  return `micro_asset_${now}_${index}_${Math.random().toString(36).slice(2, 7)}`;
}

export type MicroscopyEdit = Pick<StoredMicroscopyRecord, "cellName" | "operation" | "observedAt" | "note">;

export function applyMicroscopyEdit(record: StoredMicroscopyRecord, changes: MicroscopyEdit, now = Date.now()): StoredMicroscopyRecord {
  if (!changes.cellName.trim()) throw new Error("请填写细胞 / 样本名称。");
  if (!changes.observedAt || !Number.isFinite(Date.parse(changes.observedAt))) throw new Error("请填写有效的观察时间。");
  return { ...record, cellName: changes.cellName.trim(), operation: changes.operation.trim() || "观察/拍照", observedAt: changes.observedAt, note: changes.note.trim(), updatedAt: Math.max(now, (record.updatedAt ?? record.createdAt) + 1) };
}

export async function editMicroscopyRecord(id: string, changes: MicroscopyEdit, expectedVersion: number) {
  const db = await openDb();
  try {
    return await new Promise<StoredMicroscopyRecord>((resolve, reject) => {
      const tx = db.transaction(MICROSCOPY_STORE_NAME, "readwrite");
      const store = tx.objectStore(MICROSCOPY_STORE_NAME);
      const request = store.get(id);
      let updated: StoredMicroscopyRecord;
      let failure: unknown;
      request.onsuccess = () => {
        try {
          if (!request.result) throw new Error("记录已被删除，本次不会重新创建它。请另行保留编辑内容。");
          const old = normalizeMicroscopyRecord(request.result);
          if ((old.updatedAt ?? old.createdAt) !== expectedVersion) throw new Error("记录已在其他页面修改。请保留当前输入，刷新后核对再编辑。");
          updated = applyMicroscopyEdit(old, changes);
          store.put(updated);
        } catch (error) { failure = error; tx.abort(); }
      };
      tx.oncomplete = () => resolve(updated);
      tx.onabort = () => reject(failure ?? tx.error ?? new Error("编辑未保存，请重试。"));
      tx.onerror = () => reject(tx.error ?? new Error("编辑未保存，请重试。"));
    });
  } finally { db.close(); }
}

export function filterMicroscopyRecords(records: StoredMicroscopyRecord[], query = "", sample = "") {
  const words = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return records.filter((record) => {
    if (sample && record.cellName !== sample) return false;
    const text = [record.cellName, record.operation, record.note, record.observedAt, ...record.assets.map((asset) => asset.name)].join(" ").toLocaleLowerCase();
    return words.every((word) => text.includes(word));
  }).sort((a, b) => b.observedAt.localeCompare(a.observedAt) || b.createdAt - a.createdAt);
}
