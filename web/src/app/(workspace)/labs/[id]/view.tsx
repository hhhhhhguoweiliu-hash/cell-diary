"use client";

import Link from "next/link";
import { useData } from "@/components/data-provider";
import { BackLink, StatusBadge, formatDate } from "@/components/ui";

export function LabView({ id }: { id: string }) {
  const { state } = useData();
  const lab = state.labs.find((item) => item.id === id);
  if (!lab) return <div className="panel-card"><BackLink href="/labs">返回课题组</BackLink><h1>课题组不存在</h1></div>;
  const members = state.labMembers.filter((item) => item.labId === id).map((member) => ({ ...member, user: state.users.find((user) => user.id === member.userId) }));
  const cases = state.helpCases.filter((item) => item.labId === id);
  const protocols = state.protocols.filter((item) => item.labId === id);
  return <>
    <BackLink href="/labs">返回我的课题组</BackLink>
    <section className="lab-hero"><span className="eyebrow">LAB KNOWLEDGE</span><h1>{lab.name}</h1><p>{lab.description}</p><div className="privacy-note"><b>隐私边界</b> 加入课题组 ≠ 个人 Cell 自动公开。当前页面只显示主动发布的 Help Case 和组内 Protocol。</div></section>
    <section className="lab-detail-grid"><div className="content-stack"><article className="panel-card"><div className="section-row"><div><span className="card-kicker">NEEDS ATTENTION</span><h2>待帮看</h2></div><span className="count-pill">{cases.filter((item) => item.status === "open").length}</span></div><div className="case-list">{cases.filter((item) => item.status !== "resolved").map((item) => <Link href={`/help/${item.id}`} key={item.id}><div><StatusBadge status={item.status} /><h3>{item.question}</h3><p>{item.contextSummary}</p></div><span>→</span></Link>)}</div></article><article className="panel-card"><div className="section-row"><div><span className="card-kicker">RESOLVED EXPERIENCE</span><h2>已解决经验</h2></div></div><div className="case-list">{cases.filter((item) => item.status === "resolved").map((item) => { const outcome = state.helpOutcomes.find((entry) => entry.helpCaseId === item.id); return <Link href={`/help/${item.id}`} key={item.id}><div><h3>{item.question}</h3><p>{outcome?.note}</p><small>{outcome ? formatDate(outcome.resolvedAt) : "Outcome 待补"}</small></div><span>→</span></Link>; })}</div></article></div>
      <aside className="content-stack"><article className="panel-card"><span className="card-kicker">MEMBERS</span><h2>{members.length} 位成员</h2><div className="member-list">{members.map((member) => <div key={member.id}><span className="avatar">{member.user?.avatarInitials}</span><span><strong>{member.user?.displayName}</strong><small>{member.role}</small></span></div>)}</div></article><article className="panel-card"><span className="card-kicker">PROTOCOL AREA</span><h2>组内 Protocol</h2>{protocols.map((protocol) => <Link className="protocol-mini" href="/protocols" key={protocol.id}><strong>{protocol.title}</strong><span>{protocol.cellLine} · 查看版本与执行 →</span></Link>)}</article></aside>
    </section>
  </>;
}
