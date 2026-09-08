"use client";

import Link from "next/link";
import { useData } from "@/components/data-provider";
import { BackLink, MediaImage, StatusBadge, VisibilityBadge, formatDate } from "@/components/ui";
import styles from "./view.module.css";

export function CellDiaryView({ id }: { id: string }) {
  const { state } = useData();
  const cell = state.cells.find((item) => item.id === id);
  if (!cell) return <div className="panel-card"><BackLink href="/cells">返回 Cell</BackLink><h1>这批 Cell 不在当前开发数据中</h1><p>它可能尚未同步，或属于另一个用户空间。</p></div>;
  const records = state.records.filter((record) => record.cellId === id).sort((a, b) => b.observedAt - a.observedAt);
  const help = state.helpCases.find((item) => item.cellId === id && item.status !== "resolved");
  const latestRecordMedia = records.flatMap((record) => record.mediaAssetIds).map((assetId) => state.mediaAssets.find((asset) => asset.id === assetId)).find(Boolean);
  const cover = state.mediaAssets.find((asset) => asset.id === cell.coverAssetId) || latestRecordMedia;
  return <>
    <BackLink href="/cells">返回我的 Cell</BackLink>
    <section className="diary-hero">
      <div className="diary-hero-copy"><div className="badge-row"><StatusBadge status={cell.status} /><VisibilityBadge visibility={cell.visibility} /></div><span className="eyebrow">CELL DIARY · {cell.cellLine}</span><h1>{cell.displayName}</h1><p>{cell.condition} · {cell.medium} · {cell.experimentGroup}</p><dl className="hero-facts"><div><dt>Passage</dt><dd>P{cell.passage}</dd></div><div><dt>最近汇合</dt><dd>{cell.latestConfluence ?? "—"}%</dd></div><div><dt>培养时间点</dt><dd>{records.length}</dd></div></dl><div className="inline-actions"><button className="button disabled" disabled type="button">追加记录 · API 接入后</button><Link className="button secondary" href={`/diary/${cell.diaryId}?grant=demo-arpe-share`}>预览 Share Grant</Link></div></div>
      <MediaImage asset={cover} priority sizes="(max-width: 780px) 100vw, 44vw" />
    </section>
    {help ? <section className="attention-strip"><div><span className="card-kicker">ACTIVE HELP CASE</span><strong>{help.question}</strong><p>{help.appliedAction?.summary ?? "正在等待课题组回复"}</p></div><Link className="button secondary" href={`/help/${help.id}`}>继续求助闭环</Link></section> : null}
    <section className="timeline-section"><div className="section-row"><div><span className="card-kicker">LIVING TIMELINE</span><h2>这批 Cell 的连续培养过程</h2></div><span className="muted-copy">和小程序一样：图片跟着原 Record</span></div><div className="timeline">{records.map((record) => {
      const media = record.mediaAssetIds.map((assetId) => state.mediaAssets.find((asset) => asset.id === assetId)).filter(Boolean);
      return <article className={`timeline-item ${styles.recordAnchor}`} id={`record-${record.id}`} key={record.id}><div className="timeline-rail"><span /><i /></div><div className="timeline-card"><header><div><time>{formatDate(record.observedAt, true)}</time><h3>{record.operation}</h3></div><div className={styles.recordBadges}><span className="record-kind">{record.kind}</span>{media.length ? <span className="count-pill">{media.length} 图</span> : null}</div></header><div className="record-metrics"><span>汇合 <b>{record.confluence ?? "—"}%</b></span><span>Passage <b>P{record.passage}</b></span><span>形态 <b>{record.morphology}</b></span></div><p>{record.note}</p>{media.length ? <div className={`${styles.mediaGrid} ${media.length === 1 ? styles.single : ""}`}>{media.map((asset) => asset ? <MediaImage asset={asset} key={asset.id} sizes="(max-width: 760px) 100vw, 34vw" /> : null)}</div> : null}</div></article>;
    })}</div></section>
  </>;
}
