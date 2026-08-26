"use client";

import Link from "next/link";
import { useData } from "@/components/data-provider";
import { PageHeader } from "@/components/ui";

export default function LabsPage() {
  const { state } = useData();
  const memberships = state.labMembers.filter((member) => member.userId === state.activeUserId);
  const labs = state.labs.filter((lab) => memberships.some((member) => member.labId === lab.id));
  return <>
    <PageHeader eyebrow="LAB KNOWLEDGE LOOP" title="课题组实验记忆" description="不做聊天替代品。这里只沉淀真实 Cell 上的问题、回答、实际行动、Outcome 与可复用 Protocol。" />
    <section className="lab-intro panel-card"><div><span className="card-kicker">WHY THIS EXISTS</span><h2>回答一次，整个组以后都能用。</h2></div><p>加入课题组不会自动公开个人 Cell。只有用户主动发布的 Help Case、授权的 Protocol 或明确的 Share Grant 才进入协作范围。</p></section>
    <section className="lab-grid">{labs.map((lab) => { const memberCount = state.labMembers.filter((item) => item.labId === lab.id).length; const cases = state.helpCases.filter((item) => item.labId === lab.id); return <Link className="lab-card" href={`/labs/${lab.id}`} key={lab.id}><div className="lab-mark">LAB</div><div><span className="card-kicker">PRIVATE LAB MEMORY</span><h2>{lab.name}</h2><p>{lab.description}</p><dl><div><dt>成员</dt><dd>{memberCount}</dd></div><div><dt>待帮看</dt><dd>{cases.filter((item) => item.status === "open").length}</dd></div><div><dt>已解决经验</dt><dd>{cases.filter((item) => item.status === "resolved").length}</dd></div></dl></div></Link>; })}</section>
  </>;
}
