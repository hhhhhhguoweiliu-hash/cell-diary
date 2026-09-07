"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import styles from "./local-microscopy-overview.module.css";
import { filterMicroscopyRecords, listMicroscopyRecords, type StoredMicroscopyRecord } from "@/lib/microscopy-records";

export function LocalMicroscopyOverview() {
  const [records, setRecords] = useState<StoredMicroscopyRecord[]>([]);
  const [status, setStatus] = useState("正在读取本机记录…");
  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const rows = await listMicroscopyRecords();
        if (active) { setRecords(filterMicroscopyRecords(rows)); setStatus(""); }
      } catch { if (active) setStatus("本机记录暂时无法读取，请稍后重试；不要清理站点数据。"); }
    }
    void refresh();
    window.addEventListener("focus", refresh);
    return () => { active = false; window.removeEventListener("focus", refresh); };
  }, []);
  const names = Array.from(new Set(records.map((record) => record.cellName)));
  return <section className={styles.overview} aria-label="本机显微记录">
    {status && <p role="status">{status}</p>}
    <div className="metric-grid">
      <article><span>本机样本名称</span><strong>{names.length}</strong><small>同名记录归在一起</small></article>
      <article><span>显微记录</span><strong>{records.length}</strong><small>按真实观察时间回顾</small></article>
      <article><span>图片预览</span><strong>{records.reduce((sum, record) => sum + record.assets.length, 0)}</strong><small>保存在当前浏览器</small></article>
      <article><span>数据保护</span><strong>本地</strong><small>定期导出备份，原文件另行保留</small></article>
    </div>
    <div className="split-section">
      <article className="panel-card"><div className="section-row"><h2>我的样本</h2><Link href="/microscopy-import">导入 / 管理</Link></div>
        {!names.length && !status && <p>还没有记录。从电脑选择图片，建立第一条观察。</p>}
        <div className="compact-list">{names.map((name) => <Link key={name} href={`/microscopy-import?sample=${encodeURIComponent(name)}`}><span><strong style={{ overflowWrap: "anywhere" }}>{name}</strong><small>{records.filter((record) => record.cellName === name).length} 条观察</small></span><span>查看时间线 →</span></Link>)}</div>
      </article>
      <article className="panel-card"><div className="section-row"><h2>最近观察</h2><Link href="/microscopy-import">全部记录</Link></div>
        <div className="compact-list">{records.slice(0, 5).map((record) => <Link key={record.id} href={`/microscopy-import#record-${encodeURIComponent(record.id)}`}><span><strong style={{ overflowWrap: "anywhere" }}>{record.cellName} · {record.operation}</strong><small>{record.observedAt.replace("T", " ")}</small></span><span>查看 / 编辑 →</span></Link>)}</div>
        {!records.length && !status && <Link className="button primary" href="/microscopy-import">添加第一条显微记录</Link>}
      </article>
    </div>
  </section>;
}
