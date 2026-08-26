"use client";

import { useData } from "@/components/data-provider";
import { PageHeader, StatusBadge, VisibilityBadge, formatDate } from "@/components/ui";

export default function ProtocolsPage() {
  const { state } = useData();
  return <>
    <PageHeader eyebrow="PROTOCOL × EXECUTION × OUTCOME" title="Protocol 从真实执行中生长" description="不是出售一份 PDF。版本、Fork、真实 Run 与结果证据共同决定一套方法是否值得复用。" action={<button className="button secondary" type="button" title="Live action adapter 已预留，当前保存在 mock repository">创建 Protocol 草稿</button>} />
    <section className="protocol-principle"><div><strong>01</strong><span>创建 / 版本</span></div><i>→</i><div><strong>02</strong><span>Run / Execution</span></div><i>→</i><div><strong>03</strong><span>Outcome / 证据</span></div></section>
    <section className="protocol-list">{state.protocols.map((protocol) => { const versions = state.protocolVersions.filter((item) => item.protocolId === protocol.id).sort((a, b) => b.version - a.version); const executions = state.protocolExecutions.filter((item) => versions.some((version) => version.id === item.protocolVersionId)); return <article className="protocol-card" key={protocol.id}>
      <header><div><div className="badge-row"><VisibilityBadge visibility={protocol.visibility} /><span className="version-badge">V{versions[0]?.version}</span></div><span className="card-kicker">{protocol.cellLine}</span><h2>{protocol.title}</h2><p>{protocol.summary}</p></div><button className="icon-button" type="button" aria-label="更多操作">···</button></header>
      <div className="protocol-body"><div><h3>当前版本步骤</h3><ol>{versions[0]?.steps.map((step) => <li key={step.id}>{step.instruction}</li>)}</ol></div><div><h3>版本历史</h3>{versions.map((version) => <div className="version-row" key={version.id}><b>V{version.version}</b><span>{version.changeNote}</span><time>{formatDate(version.createdAt)}</time></div>)}</div></div>
      <footer><div><span className="card-kicker">REAL EXECUTIONS</span>{executions.map((execution) => { const outcome = state.protocolOutcomes.find((entry) => entry.protocolExecutionId === execution.id); return <div className="execution-row" key={execution.id}><StatusBadge status={execution.status} /><span>{execution.id === "execution-arpe-p24" ? "当前 P24 Cell Diary" : "历史 P23 执行"}</span><b>{outcome?.result ?? "Outcome 待补"}</b></div>; })}</div><div className="inline-actions"><button className="button secondary" type="button">Fork 草稿</button><button className="button primary" type="button">开始一次 Run</button></div></footer>
    </article>; })}</section>
    <section className="roadmap-note panel-card"><span className="card-kicker">P0 BOUNDARY</span><h2>结构已经成立，高级编辑留给下一阶段</h2><p>本版先证明 Protocol、Version、Execution 与独立 Protocol Outcome 的关系；富文本编辑、diff、引用、公开索引与 Fork lineage 后续在 live API 上完善。</p></section>
  </>;
}
