"use client";

import { useState } from "react";
import Link from "next/link";
import { useData } from "@/components/data-provider";
import { BackLink, StatusBadge, VisibilityBadge, formatDate } from "@/components/ui";
import type { HelpOutcome, HelpResponse } from "@/domain/models";

const assessmentLabel: Record<HelpResponse["judgment"], string> = { normal: "看起来正常", watch: "建议继续观察", abnormal: "我觉得有异常", unclear: "信息不足 / 无法判断" };
const resultLabel: Record<HelpOutcome["result"], string> = { recovered: "恢复正常", improved: "有所改善", unchanged: "没有明显变化", worse: "更严重", contamination: "后续确认污染", other: "其他结果", unknown: "仍无法判断" };

export function HelpCaseView({ id }: { id: string }) {
  const { state, submitResponse, saveAction, saveOutcome } = useData();
  const item = state.helpCases.find((help) => help.id === id);
  const [responseNote, setResponseNote] = useState("");
  const [assessment, setAssessment] = useState<HelpResponse["judgment"]>("watch");
  const [suggestions, setSuggestions] = useState("继续观察, 补拍同一区域");
  const [actionSummary, setActionSummary] = useState(item?.appliedAction?.summary ?? "");
  const [result, setResult] = useState<HelpOutcome["result"]>("improved");
  const [outcomeNote, setOutcomeNote] = useState("");
  if (!item) return <div className="panel-card"><BackLink href="/help">返回求助</BackLink><h1>Help Case 不存在</h1></div>;
  const cell = state.cells.find((entry) => entry.id === item.cellId);
  const responses = state.helpResponses.filter((entry) => entry.helpCaseId === id);
  const outcome = state.helpOutcomes.find((entry) => entry.helpCaseId === id);
  const owner = state.users.find((user) => user.id === item.ownerUserId);
  const isOwner = item.ownerUserId === state.activeUserId;

  return <>
    <BackLink href="/help">返回 Help Loop</BackLink>
    <section className="help-hero panel-card"><div className="badge-row"><StatusBadge status={item.status === "open" && item.appliedAction ? "action-recorded" : item.status} /><VisibilityBadge visibility={item.visibility} /></div><span className="eyebrow">HELP CASE · {cell?.cellLine}</span><h1>{item.question}</h1><p>{item.contextSummary}</p><div className="case-meta"><span>提问者 {owner?.displayName}</span><span>{formatDate(item.createdAt, true)}</span><Link href={`/cells/${item.cellId}`}>查看 Cell Diary</Link></div></section>
    <ol className="flow-rail" aria-label="Help 闭环进度"><li className="done"><b>1</b><span>问题与上下文</span></li><li className={responses.length ? "done" : "current"}><b>2</b><span>同行评价</span></li><li className={item.appliedAction ? "done" : "current"}><b>3</b><span>实际行动</span></li><li className={outcome ? "done" : "current"}><b>4</b><span>Outcome</span></li></ol>
    <section className="help-detail-grid">
      <div className="content-stack">
        <article className="panel-card"><div className="section-row"><div><span className="card-kicker">PEER RESPONSES</span><h2>判断与建议</h2></div><span className="count-pill">{responses.length}</span></div><div className="response-list">{responses.map((response) => { const responder = state.users.find((user) => user.id === response.responderUserId); return <div className="response-card" key={response.id}><header><span className="avatar">{responder?.avatarInitials}</span><div><strong>{responder?.displayName}</strong><small>{formatDate(response.createdAt, true)} · {Math.round(response.confidence * 100)}% confidence</small></div><span className="assessment">{assessmentLabel[response.judgment]}</span></header><p>{response.note}</p><div className="tag-row">{response.suggestions.map((tag) => <span key={tag}>{tag}</span>)}</div></div>; })}</div></article>
        {!isOwner && item.status === "open" ? <form className="panel-card form-card" onSubmit={(event) => { event.preventDefault(); submitResponse({ helpCaseId: id, judgment: assessment, suggestions: suggestions.split(/[,，]/).map((value) => value.trim()).filter(Boolean), note: responseNote, confidence: 0.5 }); setResponseNote(""); }}><span className="card-kicker">ADD RESPONSE</span><h2>给出结构化经验意见</h2><label>你的判断<select value={assessment} onChange={(event) => setAssessment(event.target.value as HelpResponse["judgment"])}>{Object.entries(assessmentLabel).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label><label>建议（逗号分隔）<input value={suggestions} onChange={(event) => setSuggestions(event.target.value)} /></label><label>经验补充<textarea value={responseNote} onChange={(event) => setResponseNote(event.target.value)} required placeholder="说明依据和不确定性，不做确定诊断。" /></label><button className="button primary" type="submit">保存回复</button></form> : null}
      </div>
      <aside className="content-stack">
        <article className="panel-card action-card"><span className="card-kicker">ACTION ACTUALLY TAKEN</span><h2>实际做了什么</h2>{item.appliedAction ? <><p>{item.appliedAction.summary}</p><small>{formatDate(item.appliedAction.recordedAt, true)} · 采纳 {item.appliedAction.adoptedResponseIds.length} 条建议</small></> : <p className="muted-copy">还没有记录实际行动。</p>}
          {isOwner && !outcome ? <form className="inline-form" onSubmit={(event) => { event.preventDefault(); saveAction(id, actionSummary, responses.slice(0, 1).map((entry) => entry.id)); }}><label>行动记录<textarea required value={actionSummary} onChange={(event) => setActionSummary(event.target.value)} placeholder="例如：换液后观察 24 h" /></label><button className="button secondary" type="submit">保存实际行动</button></form> : null}
        </article>
        <article className="panel-card outcome-card"><span className="card-kicker">OUTCOME</span><h2>后来怎么样了？</h2>{outcome ? <div className="outcome-result"><strong>{resultLabel[outcome.result]}</strong><p>{outcome.note}</p><div className="tag-row">{outcome.actionsActuallyTaken.map((entry) => <span key={entry}>{entry}</span>)}</div><small>{formatDate(outcome.resolvedAt, true)}</small></div> : <p className="muted-copy">Outcome 还没有回传，当前经验不能被当作已验证结论。</p>}
          {isOwner && item.appliedAction && !outcome ? <form className="inline-form" onSubmit={(event) => { event.preventDefault(); saveOutcome({ helpCaseId: id, result, adoptedResponseIds: item.appliedAction?.adoptedResponseIds ?? [], actionsActuallyTaken: [item.appliedAction?.summary ?? "继续观察"], followUpRecordIds: cell?.id === "cell-arpe19" ? ["record-arpe-d6"] : [], note: outcomeNote }); }}><label>结果<select value={result} onChange={(event) => setResult(event.target.value as HelpOutcome["result"])}>{Object.entries(resultLabel).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label><label>结果说明<textarea required value={outcomeNote} onChange={(event) => setOutcomeNote(event.target.value)} placeholder="发生了什么？哪条后续记录可以支持？" /></label><button className="button primary" type="submit">补充 Outcome</button></form> : null}
        </article>
      </aside>
    </section>
  </>;
}
