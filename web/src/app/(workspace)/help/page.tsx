"use client";

import Link from "next/link";
import { useData } from "@/components/data-provider";
import { PageHeader, StatusBadge, VisibilityBadge, formatDate } from "@/components/ui";

export default function HelpPage() {
  const { state } = useData();
  const cases = [...state.helpCases].sort((a, b) => b.updatedAt - a.updatedAt);
  return <>
    <PageHeader eyebrow="HELP LOOP" title="问题不会停在一句建议" description="问题 → 同行评价 → 建议 → 实际行动 → 后续 Record → Outcome。让“后来怎么样了”成为知识的一部分。" action={<button className="button disabled" disabled type="button">创建 Help Case · 记录页接入后</button>} />
    <section className="help-summary"><article><strong>{cases.filter((item) => item.status === "open" && !item.appliedAction).length}</strong><span>待帮看</span></article><article><strong>{cases.filter((item) => item.status === "open" && item.appliedAction).length}</strong><span>已行动，等 Outcome</span></article><article><strong>{cases.filter((item) => item.status === "resolved").length}</strong><span>可复用案例</span></article></section>
    <div className="help-board">
      {cases.map((item) => { const cell = state.cells.find((cellItem) => cellItem.id === item.cellId); const responses = state.helpResponses.filter((response) => response.helpCaseId === item.id); const outcome = state.helpOutcomes.find((entry) => entry.helpCaseId === item.id); return <Link className="help-card" href={`/help/${item.id}`} key={item.id}>
        <div className="badge-row"><StatusBadge status={item.status === "open" && item.appliedAction ? "action-recorded" : item.status} /><VisibilityBadge visibility={item.visibility} /></div>
        <span className="card-kicker">{cell?.cellLine} · {formatDate(item.createdAt)}</span><h2>{item.question}</h2><p>{item.contextSummary}</p>
        <footer><span>{responses.length} 条同行回复</span><span>{item.appliedAction ? "已记录实际行动" : "等待下一步"}</span><span>{outcome ? "Outcome 已回传" : "Outcome 待补"}</span></footer>
      </Link>; })}
    </div>
  </>;
}
