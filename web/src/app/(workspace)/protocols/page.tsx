"use client";

import { FormEvent, useMemo, useState } from "react";
import { useData } from "@/components/data-provider";
import { PageHeader, StatusBadge, VisibilityBadge, formatDate } from "@/components/ui";
import type { ProtocolOutcome, Visibility } from "@/domain/models";

function parseSteps(value: string) {
  return value.split(/\r?\n/).map((line, index) => {
    const text = line.trim();
    if (!text) return null;
    const [title, ...rest] = text.split("|");
    const instruction = rest.join("|").trim() || title.trim();
    return { title: rest.length ? title.trim() : `步骤 ${index + 1}`, instruction };
  }).filter((item): item is { title: string; instruction: string } => Boolean(item?.title && item.instruction));
}

function stepsAsText(steps: Array<{ title: string; instruction: string }>) {
  return steps.map((step) => `${step.title} | ${step.instruction}`).join("\n");
}

export default function ProtocolsPage() {
  const {
    state,
    createProtocolDraft,
    createProtocolVersion,
    forkProtocolDraft,
    startProtocolRun,
    finishProtocolRun,
  } = useData();
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [cellLine, setCellLine] = useState("");
  const [summary, setSummary] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("lab");
  const [stepsText, setStepsText] = useState("观察 | 记录当前状态与关键变量\n操作 | 执行本次实验步骤\n复查 | 在约定时间记录结果");
  const [versionTarget, setVersionTarget] = useState("");
  const [versionNote, setVersionNote] = useState("");
  const [versionSteps, setVersionSteps] = useState("");
  const [runTarget, setRunTarget] = useState("");
  const [runCellId, setRunCellId] = useState("");
  const [outcomeTarget, setOutcomeTarget] = useState("");
  const [outcomeResult, setOutcomeResult] = useState<ProtocolOutcome["result"]>("successful");
  const [outcomeSummary, setOutcomeSummary] = useState("");

  const labsForUser = useMemo(() => {
    const labIds = new Set(state.labMembers.filter((item) => item.userId === state.activeUserId).map((item) => item.labId));
    return state.labs.filter((item) => labIds.has(item.id));
  }, [state]);

  function submitProtocol(event: FormEvent) {
    event.preventDefault();
    const steps = parseSteps(stepsText);
    if (!title.trim() || !cellLine.trim() || !summary.trim() || !steps.length) return;
    createProtocolDraft({
      title,
      cellLine,
      summary,
      visibility,
      status: "draft",
      labId: visibility === "lab" ? labsForUser[0]?.id : undefined,
      steps,
    });
    setTitle(""); setCellLine(""); setSummary(""); setCreateOpen(false);
  }

  function openVersion(protocolId: string) {
    const protocol = state.protocols.find((item) => item.id === protocolId);
    const current = protocol ? state.protocolVersions.find((item) => item.id === protocol.currentVersionId) : undefined;
    setVersionTarget(protocolId);
    setVersionNote("");
    setVersionSteps(current ? stepsAsText(current.steps) : "");
  }

  function submitVersion(event: FormEvent) {
    event.preventDefault();
    const steps = parseSteps(versionSteps);
    if (!versionTarget || !versionNote.trim() || !steps.length) return;
    createProtocolVersion(versionTarget, { changeNote: versionNote, steps });
    setVersionTarget(""); setVersionNote(""); setVersionSteps("");
  }

  function submitRun(event: FormEvent) {
    event.preventDefault();
    if (!runTarget || !runCellId) return;
    startProtocolRun(runTarget, runCellId);
    setRunTarget(""); setRunCellId("");
  }

  function submitOutcome(event: FormEvent) {
    event.preventDefault();
    if (!outcomeTarget || !outcomeSummary.trim()) return;
    finishProtocolRun(outcomeTarget, { result: outcomeResult, summary: outcomeSummary });
    setOutcomeTarget(""); setOutcomeSummary("");
  }

  return <>
    <PageHeader eyebrow="PROTOCOL × EXECUTION × OUTCOME" title="Protocol 从真实执行中生长" description="创建、版本、Fork、真实 Run 和 Outcome 已经能在网页端闭环。每一次执行都保留使用的是哪一版，而不是把旧记录覆盖掉。" action={<button className="button primary" type="button" onClick={() => setCreateOpen((value) => !value)}>{createOpen ? "收起" : "创建 Protocol"}</button>} />
    <section className="protocol-principle"><div><strong>01</strong><span>创建 / 版本</span></div><i>→</i><div><strong>02</strong><span>Run / Execution</span></div><i>→</i><div><strong>03</strong><span>Outcome / 证据</span></div></section>

    {createOpen && <form className="panel-card protocol-editor" onSubmit={submitProtocol}>
      <div><span className="card-kicker">NEW PROTOCOL</span><h2>创建一套可被执行和改版的方法</h2></div>
      <div className="protocol-editor-grid">
        <label className="field-label">标题<input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="例如 ARPE-19 缺氧造模前处理" /></label>
        <label className="field-label">适用细胞 / 对象<input value={cellLine} onChange={(event) => setCellLine(event.target.value)} placeholder="ARPE-19" /></label>
        <label className="field-label">可见范围<select value={visibility} onChange={(event) => setVisibility(event.target.value as Visibility)}><option value="private">仅自己</option><option value="lab">课题组</option><option value="public">公开</option></select></label>
      </div>
      <label className="field-label">摘要<textarea rows={3} value={summary} onChange={(event) => setSummary(event.target.value)} placeholder="这套方法解决什么问题、适用条件是什么……" /></label>
      <label className="field-label">步骤<textarea rows={8} value={stepsText} onChange={(event) => setStepsText(event.target.value)} /><small>每行一个步骤，推荐格式：步骤名 | 操作说明。具体参数不确定时不要为了填满而编造。</small></label>
      <div className="form-actions"><span>创建后先是草稿；后续每次改动新增 Version。</span><button className="button primary" type="submit">创建草稿</button></div>
    </form>}

    {versionTarget && <form className="panel-card protocol-editor" onSubmit={submitVersion}>
      <span className="card-kicker">NEW VERSION</span><h2>新增版本，不覆盖历史执行</h2>
      <label className="field-label">本次变更说明<input value={versionNote} onChange={(event) => setVersionNote(event.target.value)} placeholder="例如：加入 6–8 h 贴壁复查节点" /></label>
      <label className="field-label">步骤<textarea rows={9} value={versionSteps} onChange={(event) => setVersionSteps(event.target.value)} /></label>
      <div className="form-actions"><button className="button secondary" type="button" onClick={() => setVersionTarget("")}>取消</button><button className="button primary" type="submit">保存新版本</button></div>
    </form>}

    {runTarget && <form className="panel-card protocol-editor compact" onSubmit={submitRun}>
      <span className="card-kicker">START RUN</span><h2>把 Protocol 放到真实 Cell 上执行</h2>
      <label className="field-label">选择 Cell<select value={runCellId} onChange={(event) => setRunCellId(event.target.value)}><option value="">请选择</option>{state.cells.filter((cell) => cell.status !== "archived").map((cell) => <option key={cell.id} value={cell.id}>{cell.displayName} · {cell.cellLine} · P{cell.passage}</option>)}</select></label>
      <div className="form-actions"><button className="button secondary" type="button" onClick={() => setRunTarget("")}>取消</button><button className="button primary" type="submit" disabled={!runCellId}>开始 Run</button></div>
    </form>}

    {outcomeTarget && <form className="panel-card protocol-editor compact" onSubmit={submitOutcome}>
      <span className="card-kicker">RECORD OUTCOME</span><h2>这次 Run 后来怎么样了？</h2>
      <label className="field-label">结果<select value={outcomeResult} onChange={(event) => setOutcomeResult(event.target.value as ProtocolOutcome["result"])}><option value="successful">成功</option><option value="partial">部分成功</option><option value="failed">失败</option><option value="unknown">尚不确定</option></select></label>
      <label className="field-label">结果摘要<textarea rows={4} value={outcomeSummary} onChange={(event) => setOutcomeSummary(event.target.value)} placeholder="记录真实结果、偏差和下一版可能要改什么……" /></label>
      <div className="form-actions"><button className="button secondary" type="button" onClick={() => setOutcomeTarget("")}>取消</button><button className="button primary" type="submit">记录 Outcome</button></div>
    </form>}

    <section className="protocol-list">{state.protocols.map((protocol) => {
      const versions = state.protocolVersions.filter((item) => item.protocolId === protocol.id).sort((a, b) => b.version - a.version);
      const executions = state.protocolExecutions.filter((item) => item.protocolId === protocol.id).sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0));
      const current = versions.find((item) => item.id === protocol.currentVersionId) ?? versions[0];
      return <article className="protocol-card" key={protocol.id}>
        <header><div><div className="badge-row"><VisibilityBadge visibility={protocol.visibility} /><span className="version-badge">V{current?.version ?? "-"}</span>{protocol.forkedFromProtocolId && <span className="version-badge">Fork</span>}</div><span className="card-kicker">{protocol.cellLine}</span><h2>{protocol.title}</h2><p>{protocol.summary}</p></div><StatusBadge status={protocol.status} /></header>
        <div className="protocol-body"><div><h3>当前版本步骤</h3><ol>{current?.steps.map((step) => <li key={step.id}><strong>{step.title}</strong><span>{step.instruction}</span>{step.caution && <small>注意：{step.caution}</small>}</li>)}</ol></div><div><h3>版本历史</h3>{versions.map((version) => <div className="version-row" key={version.id}><b>V{version.version}</b><span>{version.changeNote}</span><time>{formatDate(version.createdAt)}</time></div>)}</div></div>
        <footer><div className="execution-stack"><span className="card-kicker">REAL EXECUTIONS</span>{!executions.length && <p className="muted">还没有真实 Run。</p>}{executions.map((execution) => { const outcome = state.protocolOutcomes.find((entry) => entry.protocolExecutionId === execution.id); const cell = state.cells.find((entry) => entry.id === execution.cellId); return <div className="execution-row" key={execution.id}><StatusBadge status={execution.status} /><span>{cell?.displayName ?? execution.cellId}</span><b>{outcome ? `${outcome.result} · ${outcome.summary}` : "Outcome 待补"}</b>{execution.status === "running" && <button className="text-button" type="button" onClick={() => { setOutcomeTarget(execution.id); setOutcomeSummary(""); }}>登记 Outcome</button>}</div>; })}</div><div className="inline-actions"><button className="button secondary" type="button" onClick={() => forkProtocolDraft(protocol.id)}>Fork 草稿</button><button className="button secondary" type="button" onClick={() => openVersion(protocol.id)}>新增版本</button><button className="button primary" type="button" onClick={() => { setRunTarget(protocol.id); setRunCellId(""); }}>开始一次 Run</button></div></footer>
      </article>;
    })}</section>

    <section className="roadmap-note panel-card"><span className="card-kicker">KNOWLEDGE ASSET</span><h2>Protocol 不再只是静态文档</h2><p>当前网页已经保留 Fork lineage、版本、Execution 与独立 Outcome。后续接上共享后端后，同一结构可以直接进入课题组协作和公开知识库，不需要重新迁数据模型。</p></section>
  </>;
}
