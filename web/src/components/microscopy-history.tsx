"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { editMicroscopyRecord, filterMicroscopyRecords, type MicroscopyEdit, type StoredMicroscopyAsset, type StoredMicroscopyRecord } from "@/lib/microscopy-records";
import styles from "./microscopy-history.module.css";

type Props = {
  records: StoredMicroscopyRecord[];
  onRefresh(): Promise<void>;
  onBackup(records: StoredMicroscopyRecord[]): Promise<void>;
  onDelete(id: string): Promise<void>;
};

function RecordCard({ record, onRefresh, onBackup, onDelete, onView, selected, onSelect }: Props & { record: StoredMicroscopyRecord; onView(asset: StoredMicroscopyAsset): void; selected: boolean; onSelect(): void }) {
  const [draft, setDraft] = useState<{ fields: MicroscopyEdit; version: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (window.location.hash === `#record-${encodeURIComponent(record.id)}`) {
      queueMicrotask(() => { setOpen(true); document.getElementById(`record-${record.id}`)?.scrollIntoView(); });
    }
  }, [record.id]);
  async function save() {
    if (!draft) return;
    setBusy(true); setMessage("");
    try {
      await editMicroscopyRecord(record.id, draft.fields, draft.version);
      setDraft(null);
      setMessage("修改已保存，图片与记录 ID 保持不变。");
      try { await onRefresh(); } catch { setMessage("修改已保存，但列表刷新失败，请重新加载页面。"); }
    } catch (error) { setMessage(error instanceof Error ? error.message : "保存失败，输入已保留。"); }
    finally { setBusy(false); }
  }
  function field(key: keyof MicroscopyEdit, value: string) {
    setDraft((current) => current ? { ...current, fields: { ...current.fields, [key]: value } } : current);
  }
  return <article className={styles.record} id={`record-${record.id}`}>
    <header className={styles.row}>
      {record.assets[0] && <button className={styles.thumb} type="button" aria-label={`放大 ${record.cellName} 首图`} onClick={() => onView(record.assets[0])}><Image src={record.assets[0].previewDataUrl} alt="" fill sizes="80px" unoptimized /></button>}
      <div className={styles.summary}><h3>{record.cellName}</h3><p>{record.observedAt.replace("T", " ")} · {record.operation}</p><small>{record.assets.length} 张图片</small></div>
      <label><input type="checkbox" checked={selected} onChange={onSelect} /> 加入对比</label>
    </header>
    <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>查看记录与全部图片</summary>
      <p className={styles.note}>{record.note || "暂无备注"}</p>
      <div className={styles.images}>{record.assets.map((asset) => <div key={asset.id}>
        <button type="button" className={styles.imageButton} onClick={() => onView(asset)} aria-label={`放大 ${asset.name}`}><Image src={asset.previewDataUrl} alt={asset.name} fill sizes="(max-width: 700px) 100vw, 30vw" unoptimized /></button>
        <p className={styles.filename}>{asset.name}</p>
        <small>{asset.width} × {asset.height}{asset.isTiff ? ` · TIFF ${asset.pageCount ?? 1} 页 · ${asset.bitsPerSample ?? "未知"} bit` : ""}</small>
        <p><a download={`${asset.name}-preview.png`} href={asset.previewDataUrl}>下载 PNG 预览</a></p>
      </div>)}</div>
    </details>
    {draft ? <form className={styles.editor} onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <label>编辑样本名称<input required value={draft.fields.cellName} onChange={(event) => field("cellName", event.target.value)} /></label>
      <label>编辑观察时间<input required type="datetime-local" value={draft.fields.observedAt} onChange={(event) => field("observedAt", event.target.value)} /></label>
      <label>编辑操作<input value={draft.fields.operation} onChange={(event) => field("operation", event.target.value)} /></label>
      <label className={styles.wide}>编辑备注<textarea rows={3} value={draft.fields.note} onChange={(event) => field("note", event.target.value)} /></label>
      <div className={styles.row}><button type="submit" disabled={busy}>{busy ? "保存中…" : "保存修改"}</button><button type="button" disabled={busy} onClick={() => { setDraft(null); setMessage(""); }}>取消编辑</button></div>
    </form> : <div className={styles.actions}>
      <button type="button" onClick={() => { setMessage(""); setDraft({ fields: { cellName: record.cellName, observedAt: record.observedAt, operation: record.operation, note: record.note }, version: record.updatedAt ?? record.createdAt }); }}>编辑记录</button>
      <button type="button" onClick={() => onBackup([record])}>备份这条记录</button>
      <button type="button" onClick={() => onDelete(record.id)}>删除记录</button>
    </div>}
    {message && <p role="status">{message}</p>}
  </article>;
}

function ComparisonImage({ record }: { record: StoredMicroscopyRecord }) {
  const [index, setIndex] = useState(0);
  const asset = record.assets[index] ?? record.assets[0];
  return <article><h3>{record.cellName}</h3><p>{record.observedAt.replace("T", " ")} · {record.operation}</p>
    <label>对比图片<select value={index} onChange={(event) => setIndex(Number(event.target.value))}>{record.assets.map((item, i) => <option key={item.id} value={i}>{item.name}</option>)}</select></label>
    {asset && <div className={styles.imageButton}><Image src={asset.previewDataUrl} alt={asset.name} fill sizes="(max-width: 700px) 100vw, 45vw" unoptimized /></div>}
  </article>;
}

export function MicroscopyHistory(props: Props) {
  const [query, setQuery] = useState("");
  const [sample, setSample] = useState("");
  const [selection, setSelection] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [asset, setAsset] = useState<StoredMicroscopyAsset | null>(null);
  const [zoom, setZoom] = useState(100);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("sample");
    if (requested) queueMicrotask(() => setSample(requested));
  }, []);
  useEffect(() => { if (asset) dialog.current?.showModal(); }, [asset]);
  const samples = Array.from(new Set(props.records.map((record) => record.cellName))).sort();
  const filtered = filterMicroscopyRecords(props.records, query, sample);
  const selected = props.records.filter((record) => selection.includes(record.id)).sort((a, b) => a.observedAt.localeCompare(b.observedAt));
  function toggle(id: string) {
    const validIds = selected.map((record) => record.id);
    if (validIds.includes(id)) setSelection(validIds.filter((value) => value !== id));
    else if (validIds.length < 2) { setSelection([...validIds, id]); setNotice(""); }
    else setNotice("每次比较两条记录，请先取消其中一条。");
  }
  return <div className={styles.history}>
    <div className={styles.filters}>
      <label>搜索记录<input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="样本、操作、备注或文件名" /></label>
      <label>筛选样本<select value={sample} onChange={(event) => setSample(event.target.value)}><option value="">全部样本</option>{samples.map((name) => <option key={name}>{name}</option>)}</select></label>
      <button type="button" onClick={() => { setQuery(""); setSample(""); }}>清除筛选</button>
    </div>
    <p>显示 {filtered.length} / {props.records.length} 条 · 按观察时间倒序 · 样本按名称归组</p>
    {notice && <p role="status">{notice}</p>}
    {selected.length > 0 && <section className={styles.comparison} aria-label="前后图片对比"><h2>前后对比 · {selected.length}/2</h2><p>选择两条记录并排查看。预览没有自动校准倍率、亮度或比例尺，不用于直接定量。</p><button type="button" onClick={() => setSelection([])}>清空对比</button><div className={styles.compareGrid}>{selected.map((record) => <ComparisonImage key={record.id} record={record} />)}</div></section>}
    {!filtered.length && <p>{props.records.length ? "没有匹配的记录，试试其他关键词或清除筛选。" : "还没有记录，先从电脑选择显微图片。"}</p>}
    {filtered.map((record) => <RecordCard key={record.id} {...props} record={record} selected={selection.includes(record.id)} onSelect={() => toggle(record.id)} onView={(image) => { setZoom(100); setAsset(image); }} />)}
    <dialog ref={dialog} className={styles.viewer} onClose={() => setAsset(null)}>
      {asset && <><div className={styles.row}><h2 className={styles.filename}>{asset.name}</h2><button type="button" onClick={() => dialog.current?.close()}>关闭图片</button></div><label>预览缩放 {zoom}%<input aria-label="预览缩放" type="range" min="50" max="300" step="25" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} /></label><div className={styles.pan}><div style={{ position: "relative", width: `${zoom}%`, minWidth: `${zoom}%`, aspectRatio: `${asset.width}/${asset.height}` }}><Image src={asset.previewDataUrl} alt={asset.name} fill sizes="90vw" unoptimized /></div></div><p>拖动滚动条查看放大区域；显示的是预览，原始文件未修改。</p></>}
    </dialog>
  </div>;
}
