"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useData } from "./data-provider";
import { STORAGE_KEY } from "@/domain/repository";

const SIDEBAR_COLLAPSED_KEY = "microdiary.sidebar.collapsed.v1";
const navigation = [
  { href: "/", label: "今日工作台", icon: "⌁" },
  { href: "/cells", label: "Cell Diary", icon: "◉" },
  { href: "/sync", label: "跨端同步", icon: "⇄" },
  { href: "/community", label: "社区", icon: "◎" },
  { href: "/help", label: "帮我看看", icon: "?" },
  { href: "/labs", label: "课题组", icon: "⌂" },
  { href: "/protocols", label: "Protocol", icon: "≋" },
  { href: "/ai", label: "AI 科研助手", icon: "✦" },
  { href: "/microscopy-import", label: "显微图片", icon: "⌗" },
];

const mobileNavigation = navigation.filter((item) => ["/", "/cells", "/sync", "/community", "/protocols", "/ai"].includes(item.href));

export function AppShell({ children }: { children: React.ReactNode }) {
  const { state, source } = useData();
  const user = state.users.find((item) => item.id === state.activeUserId);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  useEffect(() => {
    queueMicrotask(() => setSidebarCollapsed(window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1"));
  }, []);

  function toggleSidebar() {
    setSidebarCollapsed((current) => {
      const next = !current;
      window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
      return next;
    });
  }

  function exportPreservedData() {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const url = URL.createObjectURL(new Blob([raw], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "cell-diary-preserved-workspace.json";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className={`workspace-shell${sidebarCollapsed ? " sidebar-collapsed" : ""}`}>
      <aside className="sidebar">
        <button className="sidebar-toggle" type="button" onClick={toggleSidebar} aria-label={sidebarCollapsed ? "展开侧边栏" : "收起侧边栏"} title={sidebarCollapsed ? "展开侧边栏" : "收起侧边栏"}>
          {sidebarCollapsed ? "›" : "‹"}
        </button>
        <Link className="brand" href="/" aria-label="显微日记首页">
          <span className="brand-mark" aria-hidden="true">µ</span>
          <span className="brand-copy"><strong>显微日记</strong><small>MICRO DIARY</small></span>
        </Link>
        <nav className="sidebar-nav" aria-label="主导航">
          {navigation.map((item) => (
            <Link href={item.href} key={item.href} aria-label={sidebarCollapsed ? item.label : undefined} title={sidebarCollapsed ? item.label : undefined}>
              <span aria-hidden="true">{item.icon}</span><b>{item.label}</b>
            </Link>
          ))}
        </nav>
        <div className="sidebar-note">
          <span className="pulse-dot" aria-hidden="true" />
          <span className="sidebar-note-copy">本地优先 · 云同步需授权</span>
        </div>
      </aside>
      <div className="workspace-main">
        <header className="dev-banner">
          <div>
            <strong>{user?.displayName ?? "本地用户"}</strong>
            <span>{source === "legacy" || source === "recovered" ? "旧版数据保留在本机，尚未迁移；请先导出备份。" : source === "cloud" ? "已把授权的云端文字合并到本机工作区。" : "无需登录，可免费在本机记录；跨端同步需要单独授权。"}</span>
          </div>
          {source === "legacy" || source === "recovered" ? <button className="text-button" type="button" onClick={exportPreservedData}>导出保留的旧版数据</button> : null}
        </header>
        <main className="page-frame">{children}</main>
        <nav className="mobile-nav" aria-label="移动端主导航">
          {mobileNavigation.map((item) => <Link href={item.href} key={item.href}><span aria-hidden="true">{item.icon}</span>{item.label}</Link>)}
        </nav>
      </div>
    </div>
  );
}
