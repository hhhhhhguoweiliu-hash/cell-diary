import Image from "next/image";
import Link from "next/link";
import type { MediaAsset, Visibility } from "@/domain/models";
import { visibilityLabel } from "@/domain/access";

export function PageHeader({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: React.ReactNode }) {
  return <header className="page-header"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>{action ? <div className="page-action">{action}</div> : null}</header>;
}

export function StatusBadge({ status }: { status: string }) {
  const labels: Record<string, string> = { active: "培养中", attention: "需关注", archived: "已归档", open: "待帮看", "action-recorded": "已采取行动", resolved: "已有 Outcome", running: "执行中", completed: "已完成", planned: "计划中", abandoned: "已中止", draft: "草稿", published: "已发布" };
  return <span className={`status-badge status-${status}`}>{labels[status] ?? status}</span>;
}

export function VisibilityBadge({ visibility }: { visibility: Visibility }) {
  return <span className="visibility-badge">{visibilityLabel(visibility)}</span>;
}

export function MediaImage({ asset, priority = false, sizes = "(max-width: 760px) 100vw, 42vw" }: { asset?: MediaAsset; priority?: boolean; sizes?: string }) {
  if (!asset) return <div className="media-placeholder"><span>显微图待补充</span></div>;
  if (/^https?:\/\//i.test(asset.url)) {
    return <div className="media-image" role="img" aria-label={asset.alt} style={{ backgroundImage: `url(${JSON.stringify(asset.url)})`, backgroundPosition: "center", backgroundRepeat: "no-repeat", backgroundSize: "cover" }} />;
  }
  return <div className="media-image"><Image src={asset.url} alt={asset.alt} fill sizes={sizes} priority={priority} /></div>;
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return <div className="empty-state"><span aria-hidden="true">· · ·</span><strong>{title}</strong><p>{description}</p></div>;
}

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link className="back-link" href={href}>← {children}</Link>;
}

export function formatDate(value: number, withTime = false) {
  return new Intl.DateTimeFormat("zh-CN", withTime ? { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" } : { year: "numeric", month: "short", day: "numeric" }).format(value);
}
