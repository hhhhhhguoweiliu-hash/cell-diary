"use client";

import Link from "next/link";
import { LocalMicroscopyOverview } from "@/components/local-microscopy-overview";
import { PageHeader } from "@/components/ui";

export default function DashboardPage() {
  return <>
    <PageHeader eyebrow="LOCAL EXPERIMENT WORKSPACE" title="把今天的观察，接到昨天的记录上" description="在电脑上导入显微图片，编辑记录、查看时间线和比较变化。记录保存在当前浏览器，备份与恢复免费。" action={<Link className="button primary" href="/microscopy-import">添加显微记录</Link>} />
    <LocalMicroscopyOverview />
    <section className="panel-card" style={{ marginTop: 24 }}><h2>继续整理实验经验</h2><p>社区与 Protocol 当前仍是本机工作区；跨设备同步尚未连接。</p><div className="inline-actions"><Link className="button secondary" href="/community">社区草稿</Link><Link className="button secondary" href="/protocols">Protocol</Link></div></section>
  </>;
}
