"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { useData } from "@/components/data-provider";
import { PageHeader } from "@/components/ui";
import { buildMiniProgramTextSnapshot, bytesLabel, type CloudSpaceUsage, type CloudTextSnapshot } from "@/lib/cross-client-sync";

type SyncStatus = {
  linked: boolean;
  expiresAt?: number | null;
  usage?: CloudSpaceUsage | null;
};

type CloudGalleryImage = {
  fileID: string;
  url: string;
  recordId: string;
  cellId: string;
  cellName: string;
  recordLabel: string;
};

async function postSync(body: Record<string, unknown>) {
  const response = await fetch("/api/sync", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    body: JSON.stringify(body),
  });
  const payload = await response.json() as Record<string, unknown>;
  if (!response.ok || payload.success !== true) throw new Error(String(payload.error || `HTTP_${response.status}`));
  return payload;
}

function errorText(code: string) {
  const map: Record<string, string> = {
    PAIR_CODE_INVALID: "请输入小程序生成的 6 位连接码。",
    PAIR_CODE_NOT_FOUND: "连接码不存在，请在小程序重新生成。",
    PAIR_CODE_USED: "这个连接码已经使用过，请重新生成。",
    PAIR_CODE_EXPIRED: "连接码已过期，请在小程序重新生成。",
    WEB_TEXT_SYNC_CONSENT_REQUIRED: "需要先明确同意文字云同步。",
    WEB_SESSION_REQUIRED: "网页关联已失效，请重新连接小程序。",
    TEXT_SYNC_CONSENT_REQUIRED: "文字同步授权已关闭，请重新授权。",
  };
  return map[code] || `操作失败（${code}）`;
}

function galleryImages(snapshot: CloudTextSnapshot): CloudGalleryImage[] {
  const urls = snapshot.imageUrls || {};
  const items: CloudGalleryImage[] = [];
  for (const record of snapshot.records || []) {
    const metas = Array.isArray(record.imageMeta) ? record.imageMeta as Array<Record<string, unknown>> : [];
    metas.forEach((meta, index) => {
      const fileID = typeof meta.cloudFileID === "string" ? meta.cloudFileID : "";
      const url = fileID ? urls[fileID] : "";
      if (!fileID || !url) return;
      const cellName = typeof record.cellName === "string" && record.cellName ? record.cellName : "未命名 Cell";
      const cellId = typeof record.cellId === "string" ? record.cellId : "";
      const recordId = typeof record.id === "string" ? record.id : "";
      const createdAt = Number(record.createdAt || 0);
      const time = createdAt ? new Date(createdAt).toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }) : "未记录时间";
      items.push({ fileID, url, recordId, cellId, cellName, recordLabel: `${time} · 图片 ${index + 1}` });
    });
  }
  return items;
}

export default function SyncPage() {
  const { state, mergeCloudText } = useData();
  const [status, setStatus] = useState<SyncStatus>({ linked: false });
  const [code, setCode] = useState("");
  const [textConsent, setTextConsent] = useState(false);
  const [imageConsent, setImageConsent] = useState(false);
  const [aiConsent, setAiConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [cloudImages, setCloudImages] = useState<CloudGalleryImage[]>([]);

  const refresh = useCallback(async () => {
    const response = await fetch("/api/sync", { cache: "no-store" });
    const payload = await response.json() as { success?: boolean; linked?: boolean; expiresAt?: number; usage?: CloudSpaceUsage | null };
    const next = { linked: Boolean(payload.linked), expiresAt: payload.expiresAt ?? null, usage: payload.usage ?? null };
    setStatus(next);
    if (next.usage) {
      setImageConsent(Boolean(next.usage.imageSyncConsent));
      setAiConsent(Boolean(next.usage.aiVisionConsent));
    }
    return next;
  }, []);

  async function loadAndMergeCloudSnapshot() {
    const payload = await postSync({ action: "snapshot" });
    const snapshot = payload.snapshot as CloudTextSnapshot;
    mergeCloudText(snapshot);
    setCloudImages(galleryImages(snapshot));
    return snapshot;
  }

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      void refresh().then(async (next) => {
        if (!active || !next.linked) return;
        try {
          const payload = await postSync({ action: "snapshot" });
          if (!active) return;
          const snapshot = payload.snapshot as CloudTextSnapshot;
          mergeCloudText(snapshot);
          setCloudImages(galleryImages(snapshot));
        } catch {
          if (active) setCloudImages([]);
        }
      }).catch(() => {
        if (active) setStatus({ linked: false });
      });
    });
    return () => { active = false; };
  }, [mergeCloudText, refresh]);

  async function pull() {
    await loadAndMergeCloudSnapshot();
    setMessage("已把小程序的 Cell / Record 文字、数值和已上传云图同步到网页；云图会归回原来的 Record，不会另建一套图片记录。");
    await refresh();
  }

  async function link(event: FormEvent) {
    event.preventDefault();
    if (!textConsent || busy) return;
    setBusy(true); setMessage("");
    try {
      await postSync({ action: "link", code: code.trim(), textSync: true });
      await refresh();
      await pull();
      setCode("");
    } catch (error) { setMessage(errorText(error instanceof Error ? error.message : "LINK_FAILED")); }
    finally { setBusy(false); }
  }

  async function push() {
    setBusy(true); setMessage("");
    try {
      const snapshot = buildMiniProgramTextSnapshot(state);
      await postSync({ action: "push", ...snapshot });
      setMessage("当前网页工作区中可与小程序兼容的 Cell / Record 文字已同步到云端。图片、TIFF、社区草稿等没有随这次操作上传。");
      await refresh();
    } catch (error) { setMessage(errorText(error instanceof Error ? error.message : "SYNC_FAILED")); }
    finally { setBusy(false); }
  }

  async function refreshCloudGallery() {
    setBusy(true); setMessage("");
    try {
      await loadAndMergeCloudSnapshot();
      setMessage("已刷新云端图片，并自动把它们放回各自原来的 Cell / Record。");
      await refresh();
    } catch (error) { setMessage(errorText(error instanceof Error ? error.message : "SYNC_FAILED")); }
    finally { setBusy(false); }
  }

  async function saveConsent(nextImage: boolean, nextAi: boolean) {
    setBusy(true); setMessage("");
    try {
      await postSync({ action: "consent", textSync: true, imageSync: nextImage, aiVision: nextAi });
      setImageConsent(nextImage); setAiConsent(nextAi);
      setMessage("授权设置已更新。购买空间、图片同步、AI 识图和训练贡献仍是彼此独立的条件。");
      await refresh();
    } catch (error) { setMessage(errorText(error instanceof Error ? error.message : "CONSENT_FAILED")); }
    finally { setBusy(false); }
  }

  async function unlink() {
    if (!window.confirm("解除网页与小程序的关联？本机数据和既有云端数据都不会因此删除。")) return;
    setBusy(true); setMessage("");
    try {
      await postSync({ action: "unlink" });
      setStatus({ linked: false }); setImageConsent(false); setAiConsent(false); setCloudImages([]);
      setMessage("已解除这台网页设备的关联；本机记录和云端副本均未删除。");
    } catch (error) { setMessage(errorText(error instanceof Error ? error.message : "UNLINK_FAILED")); }
    finally { setBusy(false); }
  }

  function showMiniProgramPurchase() {
    window.alert("请打开微信里的“显微日记”小程序 → 数据与设置 → 额度中心。\n\nWeb 与小程序使用同一微信身份，虚拟支付成功后回到网页刷新即可同步 AI/空间额度。当前若小程序支付尚未开通，购买按钮会明确显示为未配置，不会伪造支付成功。");
  }

  const usage = status.usage;
  const planActive = Boolean(usage?.planActive);
  const cloudRecordCount = new Set(cloudImages.map((item) => item.recordId)).size;

  return <>
    <PageHeader
      eyebrow="MINI PROGRAM × WEB"
      title="跨端同步"
      description="同一微信身份连接小程序和网页；文字免费同步，图片空间与 AI credits 独立计量。"
      action={<span className={`ai-status ${status.linked ? "ready" : ""}`}>{status.linked ? "已关联小程序" : "尚未关联"}</span>}
    />

    {status.linked && <p><Link className="button secondary" href="/community">前往实验交流社区</Link></p>}
    {!status.linked ? <section className="panel-card" style={{ maxWidth: 760 }}>
      <span className="card-kicker">LINK ACCOUNT</span>
      <h2>用小程序连接这台电脑</h2>
      <p className="muted">在小程序「数据与设置 → 电脑网页版」生成 6 位连接码。</p>
      <form onSubmit={link} className="stack-form">
        <label className="field-label">6 位连接码
          <input inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="000000" />
        </label>
        <label className="consent-row"><input type="checkbox" checked={textConsent} onChange={(event) => setTextConsent(event.target.checked)} /><span><strong>我同意文字云同步</strong><small>允许 Cell / Record 的文字与数值在小程序和网页之间共享。</small></span></label>
        <button className="button primary" type="submit" disabled={busy || code.length !== 6 || !textConsent}>{busy ? "连接中…" : "关联并同步文字"}</button>
      </form>
    </section> : <div className="workspace-grid two-col">
      <section className="panel-card">
        <span className="card-kicker">TEXT SYNC · FREE</span>
        <h2>文字与记录同步</h2>
        <div className="inline-actions">
          <button className="button primary" type="button" disabled={busy} onClick={() => { setBusy(true); setMessage(""); void pull().catch((error) => setMessage(errorText(error instanceof Error ? error.message : "SYNC_FAILED"))).finally(() => setBusy(false)); }}>刷新小程序记录</button>
          <button className="button secondary" type="button" disabled={busy} onClick={() => void push()}>把网页文字同步到云端</button>
        </div>
      </section>

      <section className="panel-card" id="purchase">
        <span className="card-kicker">QUOTA CENTER</span>
        <h2>额度中心</h2>
        <div className="ai-credit-bar">
          <span className="ai-credit-pill">AI credits <strong>{usage?.aiCreditsBalance ?? "—"}</strong></span>
          <span className="ai-credit-pill">已获返还 <strong>{usage?.aiCreditsLifetimeEarned ?? 0}</strong></span>
          <span className="ai-credit-pill">累计消耗 <strong>{usage?.aiCreditsLifetimeSpent ?? 0}</strong></span>
        </div>
        <div className="ai-credit-bar">
          <span className="ai-credit-pill">空间已用 <strong>{usage ? bytesLabel(usage.usedBytes) : "—"}</strong></span>
          <span className="ai-credit-pill">空间额度 <strong>{usage && usage.quotaBytes > 0 ? bytesLabel(usage.quotaBytes) : "未开通"}</strong></span>
          <span className="ai-credit-pill">剩余 <strong>{usage ? bytesLabel(usage.remainingBytes) : "—"}</strong></span>
        </div>
        <div className="purchase-handoff"><p><strong>购买由小程序虚拟支付承接</strong>Web 不伪造数字服务付款。支付成功后同一微信身份的额度会在这里刷新。</p><button className="button primary" type="button" onClick={showMiniProgramPurchase}>去小程序购买</button></div>
      </section>

      <section className="panel-card">
        <span className="card-kicker">IMAGE CONSENT</span>
        <h2>图片云同步授权</h2>
        <label className="consent-row"><input type="checkbox" checked={imageConsent} disabled={busy} onChange={(event) => void saveConsent(event.target.checked, aiConsent)} /><span><strong>允许我主动选择的图片同步到云端</strong><small>不会后台扫描或自动上传本地文件。</small></span></label>
        <p className="muted">{planActive ? `当前空间套餐：${usage?.plan || "space"}` : "没有有效图片空间时，服务端会拒绝新增图片上传。"}</p>
      </section>

      <section className="panel-card">
        <span className="card-kicker">AI VISION CONSENT</span>
        <h2>AI 识图授权</h2>
        <label className="consent-row"><input type="checkbox" checked={aiConsent} disabled={busy} onChange={(event) => void saveConsent(imageConsent, event.target.checked)} /><span><strong>允许我主动选择的云端图片发送给 AI 分析</strong><small>开启一次后，AI 页面中主动选择图片并点击发送即代表本次发送；不等于同意用于训练。</small></span></label>
      </section>

      <section className="panel-card" style={{ gridColumn: "1 / -1" }}>
        <div className="section-row"><div><span className="card-kicker">CLOUD IMAGE INDEX</span><h2>云图仍归属于原记录</h2></div><button className="button secondary" type="button" disabled={busy} onClick={() => void refreshCloudGallery()}>刷新并归档</button></div>
        <div className="metric-grid cloud-image-summary">
          <article><span>已同步云图</span><strong>{cloudImages.length}</strong><small>张</small></article>
          <article><span>涉及记录</span><strong>{cloudRecordCount}</strong><small>条 Record</small></article>
        </div>
        {cloudImages.length ? <div className="compact-list">{cloudImages.slice(0, 12).map((image) => <Link key={image.fileID} href={image.cellId ? `/cells/${encodeURIComponent(image.cellId)}#record-${encodeURIComponent(image.recordId)}` : "/cells"}><span className="record-icon">图</span><div><strong>{image.cellName}</strong><small>{image.recordLabel} · 已归入原记录</small></div><span className="text-link">查看原记录 →</span></Link>)}</div> : <div className="empty-state"><strong>还没有读到云端图片</strong><p>如果小程序刚上传成功，请点“刷新并归档”。</p></div>}
      </section>

      <section className="panel-card" style={{ gridColumn: "1 / -1" }}>
        <h2>设备关联</h2>
        <button className="button secondary" type="button" disabled={busy} onClick={() => void unlink()}>解除这台电脑的关联</button>
      </section>
    </div>}

    {message ? <p className="panel-card" role="status" style={{ marginTop: 20 }}>{message}</p> : null}
  </>;
}
