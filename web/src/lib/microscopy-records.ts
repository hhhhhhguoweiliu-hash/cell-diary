import { planRestore } from "./microscopy-backup";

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
  cellName: string;
  operation: string;
  observedAt: string;
  note: string;
  createdAt: number;
  assets: StoredMicroscopyAsset[];
}

const DB_NAME = "cell-diary-web";
const STORE_NAME = "microscopyRecords";
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("当前浏览器不支持本地记录数据库"));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("无法打开本地记录数据库"));
  });
}

export async function saveMicroscopyRecord(record: StoredMicroscopyRecord) {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("保存记录失败"));
    tx.onabort = () => reject(tx.error ?? new Error("保存记录被中止"));
  });
  db.close();
}

export async function listMicroscopyRecords(): Promise<StoredMicroscopyRecord[]> {
  const db = await openDb();
  const records = await new Promise<StoredMicroscopyRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const request = tx.objectStore(STORE_NAME).getAll();
    request.onsuccess = () => resolve((request.result as StoredMicroscopyRecord[]) ?? []);
    request.onerror = () => reject(request.error ?? new Error("读取记录失败"));
  });
  db.close();
  return records.sort((a, b) => b.createdAt - a.createdAt);
}

export async function deleteMicroscopyRecord(id: string) {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("删除记录失败"));
  });
  db.close();
}

export function createMicroscopyRecordId(now = Date.now()) {
  return `micro_${now}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function restoreMicroscopyRecords(incoming: StoredMicroscopyRecord[]) {
  const db = await openDb();
  try {
    return await new Promise<number>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const target = tx.objectStore(STORE_NAME);
      let count = 0;
      let failure: unknown;
      const request = target.getAll();
      request.onsuccess = () => {
        try {
          const additions = planRestore(request.result, incoming);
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
