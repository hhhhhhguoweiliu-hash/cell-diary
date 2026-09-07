"use client";

import Image from "next/image";
import Link from "next/link";
import { ChangeEvent, useEffect, useMemo, useState } from "react";
import * as UTIF from "utif";
import styles from "./page.module.css";
import { MAX_BACKUP_BYTES, parseBackup, serializeBackup } from "@/lib/microscopy-backup";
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
  StoredMicroscopyRecord,
  createMicroscopyAssetId,
  createMicroscopyRecordId,
  deleteMicroscopyRecord,
  listMicroscopyRecords,
  saveMicroscopyRecord,
  restoreMicroscopyRecords,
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
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [cellName, setCellName] = useState("");
  const [operation, setOperation] = useState("观察/拍照");
  const [observedAt, setObservedAt] = useState(nowForInput);
  const [note, setNote] = useState("");
  const [recent, setRecent] = useState<StoredMicroscopyRecord[]>([]);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupMessage, setBackupMessage] = useState("");

  const tiffCount = useMemo(() => items.filter((item) => item.isTiff).length, [items]);

  useEffect(() => {
    let cancelled = false;
    listMicroscopyRecords()
      .then((records) => { if (!cancelled) setRecent(records); })
      .catch(() => { if (!cancelled) setBackupMessage("无法读取本机记录，请勿清理浏览器数据，稍后重试。"); });
    return () => { cancelled = true; };
  }, []);

  async function refreshRecent() {
    const records = await listMicroscopyRecords();
    setRecent(records);
  }

  async function onFiles(event: ChangeEvent<HTMLInputElement>) {
    setError("");
    setSuccess("");
    const selected = Array.from(event.target.files || []);
    if (selected.length > MAX_FILES) { setError(`最多选择 ${MAX_FILES} 张，本次未导入，请分批选择。`); event.target.value = ""; return; }
    const files = selected;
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

  async function removeRecent(id: string) {
    if (!window.confirm("删除这条本机记录及预览？原始文件不会被删除。建议先导出备份。")) return;
    try { await deleteMicroscopyRecord(id); await refreshRecent(); }
    catch { setBackupMessage("删除失败，请重试。原始文件不受影响。"); }
  }

  async function exportBackup(records?: StoredMicroscopyRecord[]) {
    setBackupBusy(true);
    try {
      const raw = serializeBackup(records ?? await listMicroscopyRecords());
      const url = URL.createObjectURL(new Blob([raw], { type: "application/json" }));
      downloadDataUrl(url, `cell-diary-backup-${Date.now()}.json`);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setBackupMessage("已发起备份下载，请确认文件已保存。包含文字与预览，不包含原始 TIFF。");
    } catch (err) { setBackupMessage(err instanceof Error ? err.message : "备份失败"); }
    finally { setBackupBusy(false); }
  }

  async function importBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBackupBusy(true);
    try {
      if (file.size > MAX_BACKUP_BYTES) throw new Error("备份超过 200 MB，请分批恢复。");
      const records = parseBackup(await file.text());
      const count = await restoreMicroscopyRecords(records);
      await refreshRecent();
      setBackupMessage(`已恢复 ${count} 条记录，跳过 ${records.length - count} 条相同记录；已有记录未被覆盖。`);
    } catch (err) { setBackupMessage(err instanceof Error ? err.message : "恢复失败"); }
    finally { setBackupBusy(false); }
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
          <label><span>细胞 / 样本名称</span><input value={cellName} onChange={(event) => setCellName(event.target.value)} placeholder="例如 样本 A · 对照组" /></label>
          <label><span>观察时间</span><input type="datetime-local" value={observedAt} onChange={(event) => setObservedAt(event.target.value)} /></label>
          <label><span>操作</span><select value={operation} onChange={(event) => setOperation(event.target.value)}><option>观察/拍照</option><option>换液</option><option>传代</option><option>加药</option><option>转染</option><option>染色/成像</option><option>其他</option></select></label>
          <label className={styles.wide}><span>备注</span><textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="记录今天值得记住的变化……" rows={4} /></label>
        </div>
        <div className={styles.actions}>
          <button className={styles.button} type="button" disabled={saving || busy || !items.length} onClick={saveRecord}>{saving ? "保存中…" : "保存这条记录"}</button>
          <button className={styles.secondaryButton} type="button" disabled={!items.length} onClick={exportManifest}>导出记录信息 JSON</button>
          {!!items.length && <button className={styles.textButton} type="button" onClick={() => setItems([])}>清空图片</button>}
        </div>
        {success && <div className={styles.success}>{success}</div>}
      </section>

      <section className={styles.card}>
        <div className={styles.sectionTitle}><div><span>03</span><h2>这台电脑上的记录</h2></div><strong>{recent.length ? `${recent.length} 条` : "暂无"}</strong></div>
        <div className={styles.actions}>
          <button className={styles.secondaryButton} disabled={backupBusy} type="button" onClick={() => exportBackup()}>导出完整备份</button>
          <label>恢复备份 <input aria-label="恢复备份" type="file" accept=".json,application/json" disabled={backupBusy} onChange={importBackup} /></label>
        </div>
        <p className={styles.hint}>备份与恢复免费，仅在本机处理。备份包含记录和预览图；请另外保留科研原始文件。</p>
        {backupMessage && <p role="status">{backupMessage}</p>}
        {!recent.length ? <p className={styles.muted}>保存第一条记录后，会显示在这里。网页目前采用本地优先，不需要微信登录。</p> : <div className={styles.historyList}>
          {recent.map((record) => <article key={record.id} className={styles.historyItem}>
            <div className={styles.historyThumb}>{record.assets[0] ? <Image src={record.assets[0].previewDataUrl} alt={record.cellName} fill sizes="84px" unoptimized /> : null}</div>
            <div className={styles.historyCopy}><strong>{record.cellName}</strong><span>{record.operation} · {record.observedAt.replace("T", " ")}</span><small>{record.assets.length} 张图片{record.assets.some((asset) => asset.isTiff) ? " · 含 TIFF" : ""}{record.note ? ` · ${record.note}` : ""}</small></div>
            <button className={styles.textButton} type="button" onClick={() => removeRecent(record.id)}>删除</button>
            <details style={{ gridColumn: "1 / -1" }}><summary>查看全部图片与备份</summary>
              <div className={styles.previewGrid}>{record.assets.map((asset) => <div key={asset.id}>
                <div className={styles.previewImage}><Image src={asset.previewDataUrl} alt={asset.name} fill sizes="(max-width: 720px) 100vw, 30vw" unoptimized /></div>
                <p style={{ overflowWrap: "anywhere" }}>{asset.name}</p>
                <button className={styles.textButton} type="button" onClick={() => downloadDataUrl(asset.previewDataUrl, `${asset.name}-preview.png`)}>下载 PNG 预览</button>
              </div>)}</div>
              <button className={styles.secondaryButton} type="button" disabled={backupBusy} onClick={() => exportBackup([record])}>备份这条记录</button>
            </details>
          </article>)}
        </div>}
      </section>

      <footer className={styles.footer}>原始科研文件默认不上传云端。网页保存的是浏览器本地记录与预览；清除浏览器站点数据会删除这些本地记录。</footer>
    </section>
  </main>;
}
