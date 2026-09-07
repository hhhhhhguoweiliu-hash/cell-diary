"use client";

import Link from "next/link";
import { LocalMicroscopyOverview } from "@/components/local-microscopy-overview";
import { useData } from "@/components/data-provider";
import { MediaImage, PageHeader, StatusBadge, VisibilityBadge, formatDate } from "@/components/ui";

export default function CellsPage() {
  const { state } = useData();
  const cells = state.cells.filter((cell) => cell.ownerUserId === state.activeUserId);
  return <>
    <PageHeader eyebrow="CELL × RECORD" title="我的样本与记录" description="按样本名称回顾本机显微观察。手机小程序中的记录尚未同步到这里。" action={<Link className="button primary" href="/microscopy-import">添加显微记录</Link>} />
    <LocalMicroscopyOverview />
    {cells.length > 0 && <h2>已有 Cell 档案</h2>}
    <section className="cell-card-grid">
      {cells.map((cell, index) => { const asset = state.mediaAssets.find((item) => item.id === cell.coverAssetId); const count = state.records.filter((record) => record.cellId === cell.id).length; return <Link className="cell-card" href={`/cells/${cell.id}`} key={cell.id}>
        <MediaImage asset={asset} priority={index === 0} sizes="(max-width: 720px) 100vw, (max-width: 1100px) 50vw, 33vw" />
        <div className="cell-card-copy"><div className="badge-row"><StatusBadge status={cell.status} /><VisibilityBadge visibility={cell.visibility} /></div><h2>{cell.displayName}</h2><p>{cell.cellLine} · P{cell.passage} · {cell.experimentGroup}</p><dl><div><dt>汇合度</dt><dd>{cell.latestConfluence ?? "—"}%</dd></div><div><dt>记录</dt><dd>{count}</dd></div><div><dt>更新</dt><dd>{formatDate(cell.updatedAt)}</dd></div></dl></div>
      </Link>; })}
    </section>
  </>;
}
