"use client";

import Link from "next/link";
import { useData } from "@/components/data-provider";
import { MediaImage, PageHeader, StatusBadge, formatDate } from "@/components/ui";

export default function DashboardPage() {
  const { state } = useData();
  const mine = state.cells.filter((cell) => cell.ownerUserId === state.activeUserId && cell.status !== "archived");
  const records = state.records.filter((record) => mine.some((cell) => cell.id === record.cellId)).sort((a, b) => b.observedAt - a.observedAt);
  const helpCases = state.helpCases.filter((help) => help.ownerUserId === state.activeUserId || help.labId === "lab-retina");
  const needsOutcome = helpCases.filter((help) => help.ownerUserId === state.activeUserId && help.status === "open" && help.appliedAction);
  const activeLab = state.labs.find((lab) => state.labMembers.some((member) => member.labId === lab.id && member.userId === state.activeUserId));
  const featured = mine[0];
  const featuredAsset = state.mediaAssets.find((asset) => asset.id === featured?.coverAssetId);

  return <>
    <PageHeader eyebrow="TODAY · EXPERIMENT WORKSPACE" title="今天，哪些实验还在发生？" description="从 Cell 时间线进入求助、实际行动与 Outcome；让每一次实验判断都有后续。" action={<Link className="button primary" href="/microscopy-import">电脑导入显微图片</Link>} />
    <section className="metric-grid" aria-label="今日摘要">
      <article><span>培养中的 Cell</span><strong>{mine.length}</strong><small>{mine.filter((cell) => cell.status === "attention").length} 批需要关注</small></article>
      <article><span>最近记录</span><strong>{records.length}</strong><small>最近一次 {records[0] ? formatDate(records[0].observedAt) : "暂无"}</small></article>
      <article><span>待处理事项</span><strong>{needsOutcome.length + mine.filter((cell) => cell.status === "attention").length}</strong><small>{needsOutcome.length} 条等待 Outcome</small></article>
      <article><span>课题组待帮看</span><strong>{helpCases.filter((help) => help.status === "open").length}</strong><small>回答一次，以后还能复用</small></article>
    </section>
    <section className="dashboard-grid">
      {featured ? <article className="feature-card">
        <div className="feature-media"><MediaImage asset={featuredAsset} priority sizes="(max-width: 760px) 100vw, 48vw" /><div className="micrograph-label">P{featured?.passage} · {featured?.latestConfluence}% confluence</div></div>
        <div className="feature-copy">
          <div className="card-kicker"><span className="live-dot" />正在发生</div>
          <h2>{featured?.displayName}</h2>
          <p>{featured?.cellLine} · {featured?.condition} · {featured?.experimentGroup}</p>
          <div className="feature-stats"><span><b>{records.filter((record) => record.cellId === featured?.id).length}</b> 时间点</span><span><b>{featured?.passage}</b> Passage</span><span><b>{featured?.latestConfluence}%</b> 最近汇合</span></div>
          {featured ? <Link className="arrow-link" href={`/cells/${featured.id}`}>打开完整 Cell Diary →</Link> : null}
        </div>
      </article> : <article className="panel-card"><h2>从你的第一条记录开始</h2><p>这里还没有 Cell 记录。电脑导入的图片与记录可在显微图片工作台查看。</p><Link className="button primary" href="/microscopy-import">打开显微图片工作台</Link></article>}
      <aside className="focus-stack">
        <article className="panel-card warm-card"><div className="panel-heading"><span className="card-kicker">NEXT ACTION</span><StatusBadge status="attention" /></div><h2>补上“后来怎么样了”</h2><p>{needsOutcome[0]?.question ?? "当前没有等待 Outcome 的求助。"}</p>{needsOutcome[0] ? <Link className="arrow-link" href={`/help/${needsOutcome[0].id}`}>记录实际结果 →</Link> : <Link className="arrow-link" href="/help">查看求助 →</Link>}</article>
        <article className="panel-card"><span className="card-kicker">LAB MEMORY</span><h2>{activeLab?.name ?? "尚未加入课题组"}</h2><p>{activeLab?.description}</p>{activeLab ? <Link className="arrow-link" href={`/labs/${activeLab.id}`}>进入课题组 →</Link> : null}</article>
      </aside>
    </section>
    <section className="split-section">
      <article className="panel-card"><div className="section-row"><div><span className="card-kicker">RECENT RECORDS</span><h2>最近记录</h2></div><Link className="text-link" href="/cells">全部 Cell</Link></div><div className="compact-list">{records.slice(0, 4).map((record) => { const cell = state.cells.find((item) => item.id === record.cellId); return <Link href={`/cells/${record.cellId}`} key={record.id}><span className="record-icon">{record.kind === "passage" ? "P" : "·"}</span><span><strong>{cell?.cellLine} · {record.operation}</strong><small>{record.morphology}</small></span><time>{formatDate(record.observedAt)}</time></Link>; })}</div></article>
      <article className="panel-card"><div className="section-row"><div><span className="card-kicker">KNOWLEDGE IN PROGRESS</span><h2>Protocol / Experience</h2></div><Link className="text-link" href="/protocols">查看入口</Link></div>{state.protocols.map((protocol) => <div className="protocol-teaser" key={protocol.id}><span>V{state.protocolVersions.find((version) => version.id === protocol.currentVersionId)?.version}</span><div><strong>{protocol.title}</strong><p>{protocol.summary}</p></div></div>)}</article>
    </section>
  </>;
}
