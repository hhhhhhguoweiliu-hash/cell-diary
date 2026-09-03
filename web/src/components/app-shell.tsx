"use client";

import Link from "next/link";
import { useData } from "./data-provider";

const navigation = [
  { href: "/", label: "今日工作台", icon: "⌁" },
  { href: "/cells", label: "Cell Diary", icon: "◉" },
  { href: "/community", label: "社区", icon: "◎" },
  { href: "/help", label: "帮我看看", icon: "?" },
  { href: "/labs", label: "课题组", icon: "⌂" },
  { href: "/protocols", label: "Protocol", icon: "≋" },
  { href: "/ai", label: "AI 科研助手", icon: "✦" },
  { href: "/microscopy-import", label: "显微图片", icon: "⌗" },
];

const mobileNavigation = navigation.filter((item) => ["/", "/cells", "/community", "/protocols", "/ai"].includes(item.href));

export function AppShell({ children }: { children: React.ReactNode }) {
  const { state, source, resetDevelopmentData } = useData();
  const user = state.users.find((item) => item.id === state.activeUserId);

  return (
    <div className="workspace-shell">
      <aside className="sidebar">
        <Link className="brand" href="/" aria-label="显微日记首页">
          <span className="brand-mark" aria-hidden="true">µ</span>
          <span><strong>显微日记</strong><small>MICRO DIARY</small></span>
        </Link>
        <nav className="sidebar-nav" aria-label="主导航">
          {navigation.map((item) => (
            <Link href={item.href} key={item.href}>
              <span aria-hidden="true">{item.icon}</span>{item.label}
            </Link>
          ))}
        </nav>
        <div className="sidebar-note">
          <span className="pulse-dot" aria-hidden="true" />
          Beta repository v{state.schemaVersion} · revision {state.revision}
        </div>
      </aside>
      <div className="workspace-main">
        <header className="dev-banner">
          <div>
            <strong>Beta 本地工作区</strong>
            <span>{user?.displayName ?? "未命名用户"} · 尚未接正式跨端账号 · {source === "recovered" ? "已从旧数据恢复" : "当前浏览器数据"}</span>
          </div>
          <button className="text-button" type="button" onClick={resetDevelopmentData}>重置体验数据</button>
        </header>
        <main className="page-frame">{children}</main>
        <nav className="mobile-nav" aria-label="移动端主导航">
          {mobileNavigation.map((item) => <Link href={item.href} key={item.href}><span aria-hidden="true">{item.icon}</span>{item.label}</Link>)}
        </nav>
      </div>
    </div>
  );
}
