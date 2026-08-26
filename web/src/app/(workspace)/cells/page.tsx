"use client";

import Link from "next/link";
import { useData } from "@/components/data-provider";
import { MediaImage, PageHeader, StatusBadge, VisibilityBadge, formatDate } from "@/components/ui";

export default function CellsPage() {
  const { state } = useData();
  const cells = state.cells.filter((cell) => cell.ownerUserId === state.activeUserId);
  return <>
    <PageHeader eyebrow="CELL × RECORD" title="我的 Cell Diary" description="每一批 Cell 只建立一次；观察、换液、传代、处理与异常继续追加到同一条时间线。" action={<button className="button disabled" disabled type="button">创建 Cell · 接入后开放</button>} />
    <div className="filter-row"><button className="filter-chip active" type="button">培养中 {cells.filter((cell) => cell.status !== "archived").length}</button><button className="filter-chip" type="button">需关注 {cells.filter((cell) => cell.status === "attention").length}</button><button className="filter-chip" type="button">已归档 {cells.filter((cell) => cell.status === "archived").length}</button></div>
    <section className="cell-card-grid">
      {cells.map((cell, index) => { const asset = state.mediaAssets.find((item) => item.id === cell.coverAssetId); const count = state.records.filter((record) => record.cellId === cell.id).length; return <Link className="cell-card" href={`/cells/${cell.id}`} key={cell.id}>
        <MediaImage asset={asset} priority={index === 0} sizes="(max-width: 720px) 100vw, (max-width: 1100px) 50vw, 33vw" />
        <div className="cell-card-copy"><div className="badge-row"><StatusBadge status={cell.status} /><VisibilityBadge visibility={cell.visibility} /></div><h2>{cell.displayName}</h2><p>{cell.cellLine} · P{cell.passage} · {cell.experimentGroup}</p><dl><div><dt>汇合度</dt><dd>{cell.latestConfluence ?? "—"}%</dd></div><div><dt>记录</dt><dd>{count}</dd></div><div><dt>更新</dt><dd>{formatDate(cell.updatedAt)}</dd></div></dl></div>
      </Link>; })}
    </section>
  </>;
}
