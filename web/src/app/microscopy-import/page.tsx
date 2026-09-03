"use client";

import Image from "next/image";
import Link from "next/link";
import { ChangeEvent, useEffect, useMemo, useState } from "react";
import * as UTIF from "utif";
import styles from "./page.module.css";
import {
  MAX_IMPORT_BYTES,
  MAX_IMPORT_PIXELS,
  MAX_PREVIEW_EDGE,
  compressionText,
  fitWithin,
  isCommonImageName,
  isTiffName,
} from "@/lib/microscopy-import";
import {
  MICROSCOPY_RECORD_SCHEMA_VERSION,
  StoredMicroscopyRecord,
  buildMicroscopyBackup,
  createMicroscopyAssetId,
  createMicroscopyRecordId,
  deleteMicroscopyRecord,
  importMicroscopyBackupText,
  listMicroscopyRecords,
  saveMicroscopyRecord,
} from "@/lib/microscopy-records";

type ImportItem = {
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
};

const MAX_FILES = 20;
const MAX_BACKUP_BYTES = 300 * 1024 * 1024;

function firstTag(ifd: Record<string, unknown>, tag: string, fallback: number) {
  const value = ifd[tag];
  return Array.isArray(value) && value.length ? Number(value[0]) : fallback;
}

function bitsText(ifd: Record<string, unknown>) {
  const value = ifd.t258;
  return Array.isArray(value) && value.length ? value.join("/") : "未知";
}

function canvasDataUrl(canvas: HTMLCanvasElement) {
  let output = canvas.toDataURL("image/png");
  if (output.length <= 7_500_000) return output;
  const smaller = document.createElement("canvas");
  const factor = Math.min(1, 1024 / Math.max(canvas.width, canvas.height));
  smaller.width = Math.max(1, Math.round(canvas.width * factor));
  smaller.height = Math.max(1, Math.round(canvas.height * factor));
  smaller.getContext("2d")!.drawImage(canvas, 0, 0, smaller.width, smaller.height);
  output = smaller.toDataURL("image/png");
  return output;
}

async function regularPreview(file: File): Promise<ImportItem> {
  const bitmap = await createImageBitmap(file);
  if (bitmap.width * bitmap.height > MAX_IMPORT_PIXELS) {
    bitmap.close();
    throw new Error("图片像素过大（当前上限约 2500 万像素）");
  }
  const fit = fitWithin(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = fit.width;
  canvas.height = fit.height;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, fit.width, fit.height);
  bitmap.close();
  return {
    name: file.name,
    size: file.size,
    mime: file.type || "image/*",
    isTiff: false,
    previewDataUrl: canvasDataUrl(canvas),
    width: fit.width,
    height: fit.height,
  };
}

async function tiffPreview(file: File): Promise<ImportItem> {
  const buffer = await file.arrayBuffer();
  const ifds = UTIF.decode(buffer);
  if (!ifds.length) throw new Error("没有识别到可显示的 TIFF 图像");
  const ifd = ifds[0] as Record<string, unknown>;
  const rawWidth = firstTag(ifd, "t256", 0);
  const rawHeight = firstTag(ifd, "t257", 0);
  if (!rawWidth || !rawHeight) throw new Error("TIFF 尺寸信息无效");
  if (rawWidth * rawHeight > MAX_IMPORT_PIXELS) throw new Error("TIFF 像素过大（当前上限约 2500 万像素）");

  UTIF.decodeImage(buffer, ifds[0]);
  const rgba = UTIF.toRGBA8(ifds[0]);
  const width = Number((ifds[0] as { width?: number }).width || rawWidth);
  const height = Number((ifds[0] as { height?: number }).height || rawHeight);
  const source = document.createElement("canvas");
  source.width = width;
  source.height = height;
  source.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
  const fit = fitWithin(width, height, MAX_PREVIEW_EDGE);
  const canvas = document.createElement("canvas");
  canvas.width = fit.width;
  canvas.height = fit.height;
  canvas.getContext("2d")!.drawImage(source, 0, 0, fit.width, fit.height);
  const compression = firstTag(ifd, "t259", 0);

  return {
    name: file.name,
    size: file.size,
    mime: file.type || "image/tiff",
    isTiff: true,
    previewDataUrl: canvasDataUrl(canvas),
    width,
    height,
    pageCount: ifds.length,
    bitsPerSample: bitsText(ifd),
    compression,
    compressionText: compressionText(compression),
    samplesPerPixel: firstTag(ifd, "t277", 1),
  };
}

function nowForInput() {
  const date = new Date();
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function humanSize(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function downloadDataUrl(dataUrl: string, filename: string) {
  const anchor = document.createElement("a");
  anchor.href = dataUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

export default function MicroscopyImportPage() {
  const [items, setItems] = useState<ImportItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [backupError, setBackupError] = useState("");
  const [backupMessage, setBackupMessage] = useState("");
  const [cellName, setCellName] = useState("");
  const [operation, setOperation] = useState("观察/拍照");
  const [observedAt, setObservedAt] = useState(nowForInput);
  const [note, setNote] = useState("");
  const [recent, setRecent] = useState<StoredMicroscopyRecord[]>([]);
  const [recordCount, setRecordCount] = useState(0);

  const tiffCount = useMemo(() => items.filter((item) => item.isTiff).length, [items]);

  useEffect(() => {
    let cancelled = false;
    listMicroscopyRecords()
      .then((records) => {
        if (!cancelled) {
          setRecent(records.slice(0, 8));
          setRecordCount(records.length);
        }
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, []);

  async function refreshRecent() {
    const records = await listMicroscopyRecords();
    setRecent(records.slice(0, 8));
    setRecordCount(records.length);
  }

  async function onFiles(event: ChangeEvent<HTMLInputElement>) {
    setError("");
    setSuccess("");
    const files = Array.from(event.target.files || []).slice(0, MAX_FILES);
    if (!files.length) return;
    setBusy(true);
    const next: ImportItem[] = [];
    const failures: string[] = [];
    for (const file of files) {
      try {
        if (file.size > MAX_IMPORT_BYTES) throw new Error("文件超过 80 MB");
        if (!isCommonImageName(file.name) && !file.type.startsWith("image/")) throw new Error("暂不识别这种图片格式");
        next.push(isTiffName(file.name) ? await tiffPreview(file) : await regularPreview(file));
      } catch (err) {
        failures.push(`${file.name}：${err instanceof Error ? err.message : "无法生成预览"}`);
      }
    }
    setItems(next);
    setError(failures.join("\n"));
    setBusy(false);
    event.target.value = "";
  }

  async function saveRecord() {
    setError("");
    setSuccess("");
    if (!items.length) { setError("请先选择至少一张显微图片。"); return; }
    if (!cellName.trim()) { setError("请填写细胞/样本名称，方便以后找到这条记录。"); return; }
    setSaving(true);
    const now = Date.now();
    const record: StoredMicroscopyRecord = {
      id: createMicroscopyRecordId(now),
      schemaVersion: MICROSCOPY_RECORD_SCHEMA_VERSION,
      cellName: cellName.trim(),
      operation: operation.trim() || "观察/拍照",
      observedAt: observedAt || nowForInput(),
      note: note.trim(),
      createdAt: now,
      assets: items.map((item, index) => ({ ...item, id: createMicroscopyAssetId(index, now) })),
    };
    try {
      await saveMicroscopyRecord(record);
      await refreshRecent();
      setSuccess("已保存到这台电脑浏览器的显微日记记录中。原始 TIFF/图片仍留在原文件夹，没有自动上传云端。");
      setItems([]);
      setNote("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }

  function exportManifest() {
    if (!items.length) return;
    const manifest = {
      schema: "cell-diary-microscopy-import-v1",
      cellName,
      operation,
      observedAt,
      note,
      exportedAt: new Date().toISOString(),
      images: items.map((item) => ({
        name: item.name,
        size: item.size,
        mime: item.mime,
        isTiff: item.isTiff,
        width: item.width,
        height: item.height,
        pageCount: item.pageCount,
        bitsPerSample: item.bitsPerSample,
        compression: item.compression,
        compressionText: item.compressionText,
        samplesPerPixel: item.samplesPerPixel,
      })),
    };
    const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    downloadDataUrl(url, `cell-diary-${Date.now()}.json`);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function exportAllLocalRecords() {
    setBackupError("");
    setBackupMessage("");
    setBackupBusy(true);
    try {
      const records = await listMicroscopyRecords();
      if (!records.length) throw new Error("这台浏览器还没有可备份的显微记录");
      const backup = buildMicroscopyBackup(records);
      const blob = new Blob([JSON.stringify(backup)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      downloadDataUrl(url, `cell-diary-microscopy-backup-${Date.now()}.json`);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setBackupMessage(`已导出 ${records.length} 条本地记录及其 PNG 预览。请把备份文件放在安全位置。`);
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : "备份失败");
    } finally {
      setBackupBusy(false);
    }
  }

  async function restoreBackup(event: ChangeEvent<HTMLInputElement>) {
    setBackupError("");
    setBackupMessage("");
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) {
      setBackupError("备份文件过大，当前恢复上限为 300 MB");
      return;
    }
    setBackupBusy(true);
    try {
      const count = await importMicroscopyBackupText(await file.text());
      await refreshRecent();
      setBackupMessage(`已恢复 ${count} 条记录。相同记录 ID 会原位更新，不会先清空现有数据。`);
    } catch (err) {
      setBackupError(err instanceof Error ? err.message : "恢复失败");
    } finally {
      setBackupBusy(false);
    }
  }

  async function removeRecent(id: string) {
    if (!window.confirm("确认删除这条本地记录？删除后只能通过此前导出的备份恢复。")) return;
    await deleteMicroscopyRecord(id);
    await refreshRecent();
  }

  return <main className={styles.page}>
    <section className={styles.shell}>
      <header className={styles.header}>
        <div>
          <div className={styles.eyebrow}>显微日记 · COMPUTER WORKSPACE</div>
          <h1 className={styles.title}>电脑显微图片记录</h1>
          <p className={styles.muted}>直接从实验室电脑文件夹选择显微图片。TIFF 在浏览器本地解码并生成预览，不依赖微信文件选择器。</p>
        </div>
        <Link className={styles.secondaryButton} href="/">返回显微日记</Link>
      </header>

      <section className={styles.card}>
        <div className={styles.sectionTitle}><div><span>01</span><h2>选择显微图片</h2></div><strong>最多 {MAX_FILES} 张</strong></div>
        <label className={styles.picker}>
          <span className={styles.button}>{busy ? "正在读取…" : "选择电脑文件"}</span>
          <input type="file" multiple disabled={busy} onChange={onFiles} />
          <div className={styles.hint}>Windows/macOS 文件选择器不限制扩展名。当前可预览 JPG/JPEG/PNG/GIF/WEBP/BMP/SVG/ICO/TIF/TIFF；CZI/LIF/ND2 暂不解析。</div>
        </label>
        {!!items.length && <div className={styles.summary}>{items.length} 张已读取 · {tiffCount} 张 TIFF · 原始文件未上传</div>}
        <div className={styles.previewGrid}>
          {items.map((item, index) => <article className={styles.previewCard} key={`${item.name}-${index}`}>
            <div className={styles.previewImage}><Image src={item.previewDataUrl} alt={item.name} fill sizes="(max-width: 720px) 100vw, 30vw" unoptimized /></div>
            <div className={styles.previewBody}>
              <strong title={item.name}>{item.name}</strong>
              <small>{item.width} × {item.height} · {humanSize(item.size)}</small>
              {item.isTiff && <small>TIFF · {item.pageCount || 1} 页 · {item.bitsPerSample || "未知"} bit · {item.compressionText || "未知压缩"}</small>}
              <button className={styles.textButton} type="button" onClick={() => downloadDataUrl(item.previewDataUrl, `${item.name.replace(/\.(tif|tiff)$/i, "")}-preview.png`)}>下载 PNG 预览</button>
            </div>
          </article>)}
        </div>
        {error && <div className={styles.error}>{error}</div>}
      </section>

      <section className={styles.card}>
        <div className={styles.sectionTitle}><div><span>02</span><h2>填写这次记录</h2></div><strong>保存在当前电脑</strong></div>
        <div className={styles.formGrid}>
          <label><span>细胞 / 样本名称</span><input value={cellName} onChange={(event) => setCellName(event.target.value)} placeholder="例如 ARPE-19 · 缺氧组" /></label>
          <label><span>观察时间</span><input type="datetime-local" value={observedAt} onChange={(event) => setObservedAt(event.target.value)} /></label>
          <label><span>操作</span><select value={operation} onChange={(event) => setOperation(event.target.value)}><option>观察/拍照</option><option>换液</option><option>传代</option><option>加药</option><option>转染</option><option>染色/成像</option><option>其他</option></select></label>
          <label className={styles.wide}><span>备注</span><textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="记录今天值得记住的变化……" rows={4} /></label>
        </div>
        <div className={styles.actions}>
          <button className={styles.button} type="button" disabled={saving || busy || !items.length} onClick={saveRecord}>{saving ? "保存中…" : "保存这条记录"}</button>
          <button className={styles.secondaryButton} type="button" disabled={!items.length} onClick={exportManifest}>导出本次元数据 JSON</button>
          {!!items.length && <button className={styles.textButton} type="button" onClick={() => setItems([])}>清空图片</button>}
        </div>
        {success && <div className={styles.success}>{success}</div>}
      </section>

      <section className={styles.card}>
        <div className={styles.sectionTitle}><div><span>03</span><h2>这台电脑上的本地记录</h2></div><strong>{recordCount ? `${recordCount} 条` : "暂无"}</strong></div>
        <p className={styles.muted}>Beta 期间会沿用同一份浏览器数据库，不因普通网站升级主动清空。建议定期导出完整备份；备份包含记录与 PNG 预览，不包含原始 TIFF 文件。</p>
        <div className={styles.actions}>
          <button className={styles.secondaryButton} type="button" disabled={backupBusy || !recordCount} onClick={exportAllLocalRecords}>{backupBusy ? "处理中…" : "导出全部本地记录"}</button>
          <label className={styles.secondaryButton}>
            {backupBusy ? "处理中…" : "从备份恢复"}
            <input type="file" accept=".json,application/json" disabled={backupBusy} hidden onChange={restoreBackup} />
          </label>
        </div>
        {backupMessage && <div className={styles.success}>{backupMessage}</div>}
        {backupError && <div className={styles.error}>{backupError}</div>}
        {!recent.length ? <p className={styles.muted}>保存第一条记录后，会显示在这里。网页目前采用本地优先，不需要微信登录。</p> : <div className={styles.historyList}>
          {recent.map((record) => <article key={record.id} className={styles.historyItem}>
            <div className={styles.historyThumb}>{record.assets[0] ? <Image src={record.assets[0].previewDataUrl} alt={record.cellName} fill sizes="84px" unoptimized /> : null}</div>
            <div className={styles.historyCopy}><strong>{record.cellName}</strong><span>{record.operation} · {record.observedAt.replace("T", " ")}</span><small>{record.assets.length} 张图片{record.assets.some((asset) => asset.isTiff) ? " · 含 TIFF" : ""}{record.note ? ` · ${record.note}` : ""}</small></div>
            <button className={styles.textButton} type="button" onClick={() => removeRecent(record.id)}>删除</button>
          </article>)}
        </div>}
        {recordCount > recent.length && <p className={styles.muted}>这里只展示最近 {recent.length} 条；完整记录都保存在本地数据库和“导出全部本地记录”的备份中。</p>}
      </section>

      <footer className={styles.footer}>原始科研文件默认不上传云端。网页保存的是浏览器本地记录与预览；清除浏览器站点数据、换浏览器或换电脑前，请先导出完整备份。</footer>
    </section>
  </main>;
}
