"use client";

import Link from "next/link";
import { useData } from "@/components/data-provider";
import { canReadDiary } from "@/domain/access";
import { MediaImage, formatDate } from "@/components/ui";

export function PublicDiaryView({ diaryId, presentedGrant }: { diaryId: string; presentedGrant: string }) {
  const { state } = useData();
  const decision = canReadDiary(state, diaryId, presentedGrant);
  const cell = state.cells.find((item) => item.diaryId === diaryId);
  if (!decision.allowed || !cell) return <main className="public-shell"><header className="public-brand"><Link href="/">µ 显微日记</Link><span>SHARED CELL DIARY</span></header><section className="permission-gate"><span className="lock-mark">⌁</span><h1>这篇 Cell Diary 需要有效授权</h1><p>该 Diary 没有被设为公开。Share Grant 可能缺失、过期或已撤销；持有链接不等于资源本身变成 public。</p><div className="permission-code">ACCESS · {decision.reason}</div><Link className="button primary" href="/">回到显微日记</Link></section></main>;
  const records = state.records.filter((record) => record.cellId === cell.id).sort((a, b) => a.observedAt - b.observedAt);
  const cover = state.mediaAssets.find((asset) => asset.id === cell.coverAssetId);
  return <main className="public-shell"><header className="public-brand"><Link href="/">µ 显微日记</Link><span>{decision.reason === "public" ? "PUBLIC" : "SHARE GRANT · READ ONLY"}</span></header><section className="public-hero"><div><span className="eyebrow">A LIVING CELL DIARY</span><h1>{cell.displayName}</h1><p>{cell.cellLine} · P{cell.passage} · 连续 {records.length} 个时间点</p><div className="public-facts"><span><b>{cell.latestConfluence}%</b> 最近汇合</span><span><b>{records.length}</b> 记录</span><span><b>{cell.experimentGroup}</b> 分组</span></div></div><MediaImage asset={cover} priority sizes="(max-width: 760px) 100vw, 48vw" /></section><section className="public-timeline"><div className="public-heading"><span className="card-kicker">FROM RECORD TO KNOWLEDGE</span><h2>真实培养过程</h2><p>这里只展示本次授权允许读取的 Diary 内容；原始私有 Cell 和其他记录不会因此开放。</p></div>{records.map((record, index) => { const asset = state.mediaAssets.find((item) => item.id === record.mediaAssetIds[0]); return <article key={record.id}><div className="public-day"><b>DAY {index + 1}</b><time>{formatDate(record.observedAt)}</time></div><div className="public-record"><span>{record.operation}</span><h3>{record.morphology}</h3><p>{record.note}</p><div className="tag-row"><span>P{record.passage}</span><span>{record.confluence ?? "—"}% 汇合</span></div></div>{asset ? <MediaImage asset={asset} sizes="(max-width: 760px) 100vw, 30vw" /> : <div className="public-no-image">本时间点未共享图片</div>}</article>; })}</section><footer className="public-footer"><div><strong>你也在养 {cell.cellLine}？</strong><p>从一批真实 Cell 开始，让每天的实验自然长成可以回顾、求助和复用的日记。</p></div><Link className="button primary" href="/cells">查看 Web P0</Link></footer></main>;
}
