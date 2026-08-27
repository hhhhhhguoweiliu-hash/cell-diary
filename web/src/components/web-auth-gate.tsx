"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useData } from "./data-provider";
import { WebAuthClient, type ScanLoginChallenge } from "@/lib/api/web-auth-client";
import { getOrCreateDeviceId, WEB_DEMO_BYPASS_KEY, WEB_SESSION_KEY } from "@/lib/api/web-auth-storage";

function friendlyError(code: string) {
  const messages: Record<string, string> = {
    WEB_LOGIN_EXPIRED: "二维码已过期，请刷新后重新扫码。",
    WEB_LOGIN_CANCELLED: "你已在手机上取消这次登录。",
    WEB_LOGIN_MINI_CODE_FAILED: "暂时无法生成小程序码。请确认 webAuth 云函数已部署，并且下一版小程序已包含登录确认页。",
    WEB_LOGIN_MINI_CODE_UPLOAD_FAILED: "小程序码上传失败，请稍后重试。",
    WEB_LOGIN_MINI_CODE_URL_FAILED: "暂时无法读取小程序码，请稍后重试。",
    WEB_AUTH_FAILED: "网页登录服务暂时不可用。",
  };
  return messages[code] ?? "网页登录服务暂时不可用，请稍后重试。";
}

export function WebAuthGate({ children }: { children: React.ReactNode }) {
  const { source } = useData();
  const [ready, setReady] = useState(false);
  const [demoBypass, setDemoBypass] = useState(false);
  const [challenge, setChallenge] = useState<ScanLoginChallenge | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setDemoBypass(window.localStorage.getItem(WEB_DEMO_BYPASS_KEY) === "1");
      setReady(true);
    });
    return () => { active = false; };
  }, []);

  const browserLabel = useMemo(() => {
    if (typeof navigator === "undefined") return "网页版";
    const platform = navigator.platform || "电脑";
    const browser = /Edg\//.test(navigator.userAgent) ? "Edge" : /Chrome\//.test(navigator.userAgent) ? "Chrome" : /Safari\//.test(navigator.userAgent) ? "Safari" : "浏览器";
    return `${browser} · ${platform}`;
  }, []);

  const createChallenge = useCallback(async () => {
    setCreating(true);
    setError("");
    setChallenge(null);
    try {
      const deviceId = getOrCreateDeviceId(window.localStorage);
      const client = new WebAuthClient();
      const next = await client.create(deviceId, browserLabel, "显微日记网页版");
      setChallenge(next);
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : "WEB_AUTH_FAILED";
      setError(friendlyError(code));
    } finally {
      setCreating(false);
    }
  }, [browserLabel]);

  useEffect(() => {
    if (!ready || source === "loading" || source === "live" || demoBypass || challenge || creating || error) return;
    let active = true;
    queueMicrotask(() => {
      if (active) void createChallenge();
    });
    return () => { active = false; };
  }, [challenge, createChallenge, creating, demoBypass, error, ready, source]);

  useEffect(() => {
    if (!challenge) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const client = new WebAuthClient();

    const poll = async () => {
      try {
        const result = await client.poll(challenge.challengeId, challenge.sessionToken);
        if (cancelled) return;
        if (result.linked || result.status === "confirmed") {
          window.localStorage.setItem(WEB_SESSION_KEY, challenge.sessionToken);
          window.localStorage.removeItem(WEB_DEMO_BYPASS_KEY);
          window.location.reload();
          return;
        }
        timer = setTimeout(poll, 1400);
      } catch (cause) {
        if (cancelled) return;
        const code = cause instanceof Error ? cause.message : "WEB_AUTH_FAILED";
        if (code === "WEB_LOGIN_EXPIRED" || code === "WEB_LOGIN_CANCELLED") {
          setChallenge(null);
          setError(friendlyError(code));
          return;
        }
        timer = setTimeout(poll, 2200);
      }
    };

    timer = setTimeout(poll, 900);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [challenge]);

  if (!ready || source === "loading") {
    return <div className="auth-shell"><div className="auth-card auth-loading"><span className="auth-spinner" />正在检查登录状态…</div></div>;
  }

  if (source === "live" || demoBypass) return children;

  return (
    <div className="auth-shell">
      <div className="auth-brand"><span>µ</span><strong>显微日记</strong><small>MICRO DIARY</small></div>
      <section className="auth-card">
        <div className="eyebrow">WECHAT LOGIN</div>
        <h1>用微信扫一扫，继续你的 Cell Diary</h1>
        <p className="auth-lead">不用连接码。微信扫码后会直接打开「显微日记」小程序，由你在手机上确认这台电脑的登录。</p>

        {challenge ? (
          <div className="auth-qr-wrap">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="auth-qr" src={challenge.qrCodeUrl} alt="显微日记微信扫码登录小程序码" />
            <div className="auth-qr-copy"><strong>打开微信扫一扫</strong><span>扫码后在小程序中点击「确认登录」</span></div>
          </div>
        ) : (
          <div className="auth-qr-placeholder">
            {creating ? <><span className="auth-spinner" />正在生成小程序码…</> : <span>小程序码尚未生成</span>}
          </div>
        )}

        {error ? <div className="auth-error">{error}</div> : null}

        <div className="auth-actions">
          <button className="button primary" type="button" disabled={creating} onClick={() => void createChallenge()}>{challenge ? "刷新二维码" : "重新生成二维码"}</button>
          <button className="button secondary" type="button" onClick={() => {
            window.localStorage.setItem(WEB_DEMO_BYPASS_KEY, "1");
            setDemoBypass(true);
          }}>先看看演示版</button>
        </div>
        <p className="auth-privacy">扫码登录只用于识别你在显微日记小程序里的数据身份。不会获取微信密码，也不会自动把私密实验记录公开。</p>
      </section>
    </div>
  );
}
