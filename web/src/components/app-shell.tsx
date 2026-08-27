"use client";

import Link from "next/link";
import { useData } from "./data-provider";
import { WEB_DEMO_BYPASS_KEY } from "@/lib/api/web-auth-storage";

const navigation = [
  { href: "/", label: "今日工作台", icon: "⌁" },
  { href: "/cells", label: "Cell Diary", icon: "◉" },
  { href: "/help", label: "帮我看看", icon: "?" },
  { href: "/labs", label: "课题组", icon: "⌂" },
  { href: "/protocols", label: "Protocol", icon: "≋" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { state, source, resetDevelopmentData, logoutLive } = useData();
  const user = state.users.find((item) => item.id === state.activeUserId);
  const live = source === "live";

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
          {live ? `微信云端同步 · ${state.cells.length} 个 Cell` : `演示 repository v${state.schemaVersion} · revision ${state.revision}`}
        </div>
      </aside>
      <div className="workspace-main">
        <header className="dev-banner">
          <div>
            <strong>{live ? "微信小程序已连接" : "演示数据模式"}</strong>
            <span>{live ? `${user?.displayName ?? "微信用户"} · Cell / Record 来自你的小程序云端数据` : `${user?.displayName ?? "未命名用户"} · 当前仅供浏览产品界面`}</span>
          </div>
          {live ? (
            <button className="text-button" type="button" onClick={() => void logoutLive()}>退出网页版</button>
          ) : (
            <div className="inline-actions">
              <button className="text-button" type="button" onClick={() => {
                window.localStorage.removeItem(WEB_DEMO_BYPASS_KEY);
                window.location.reload();
              }}>微信扫码登录</button>
              <button className="text-button" type="button" onClick={resetDevelopmentData}>重置演示数据</button>
            </div>
          )}
        </header>
        <main className="page-frame">{children}</main>
        <nav className="mobile-nav" aria-label="移动端主导航">
          {navigation.slice(0, 4).map((item) => <Link href={item.href} key={item.href}><span aria-hidden="true">{item.icon}</span>{item.label}</Link>)}
        </nav>
      </div>
    </div>
  );
}
