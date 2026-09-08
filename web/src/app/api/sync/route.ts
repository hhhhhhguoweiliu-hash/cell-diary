import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { callWebDiary, safeErrorCode, WEB_SESSION_COOKIE } from "@/lib/server/web-diary";

export const runtime = "nodejs";

type SyncRequest = {
  action?: unknown;
  code?: unknown;
  textSync?: unknown;
  imageSync?: unknown;
  aiVision?: unknown;
  cells?: unknown;
  records?: unknown;
};

type UsageConsent = {
  imageSyncConsent?: boolean;
  aiVisionConsent?: boolean;
};

async function sessionToken() {
  return (await cookies()).get(WEB_SESSION_COOKIE)?.value || "";
}

function bool(value: unknown) {
  return value === true;
}

export async function GET() {
  const token = await sessionToken();
  if (!token) return NextResponse.json({ success: true, linked: false });
  try {
    const status = await callWebDiary<{ linked: boolean; expiresAt?: number }>("status", {}, token);
    if (!status.linked) return NextResponse.json({ success: true, linked: false });
    let usage = null;
    try { usage = await callWebDiary("spaceStatus", {}, token); } catch { /* backend may still be old during staged rollout */ }
    return NextResponse.json({ success: true, linked: true, expiresAt: status.expiresAt ?? null, usage });
  } catch {
    return NextResponse.json({ success: true, linked: false });
  }
}

export async function POST(request: Request) {
  let body: SyncRequest;
  try { body = await request.json() as SyncRequest; }
  catch { return NextResponse.json({ success: false, error: "INVALID_JSON" }, { status: 400 }); }

  const action = typeof body.action === "string" ? body.action : "";
  try {
    if (action === "link") {
      const code = typeof body.code === "string" ? body.code.trim() : "";
      if (!/^\d{6}$/.test(code)) return NextResponse.json({ success: false, error: "PAIR_CODE_INVALID" }, { status: 400 });
      if (!bool(body.textSync)) return NextResponse.json({ success: false, error: "WEB_TEXT_SYNC_CONSENT_REQUIRED" }, { status: 400 });
      const linked = await callWebDiary<{ linked: boolean; sessionToken: string; expiresAt: number }>("redeemPairCode", { code, deviceLabel: "显微日记 Web" });
      const jar = await cookies();
      jar.set(WEB_SESSION_COOKIE, linked.sessionToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: Math.max(60, Math.floor((linked.expiresAt - Date.now()) / 1000)),
      });
      try {
        const current = await callWebDiary<UsageConsent>("spaceStatus", {}, linked.sessionToken);
        await callWebDiary("setPreferences", {
          textSync: true,
          imageSync: Boolean(current.imageSyncConsent),
          aiVision: Boolean(current.aiVisionConsent),
        }, linked.sessionToken);
      } catch { /* staged deployment: old backend still supports read-only snapshot */ }
      return NextResponse.json({ success: true, linked: true, expiresAt: linked.expiresAt });
    }

    const token = await sessionToken();
    if (!token) return NextResponse.json({ success: false, error: "WEB_SESSION_REQUIRED" }, { status: 401 });

    if (action === "snapshot") {
      const snapshot = await callWebDiary("snapshot", {}, token);
      return NextResponse.json({ success: true, snapshot });
    }
    if (action === "push") {
      if (!Array.isArray(body.cells) || !Array.isArray(body.records)) return NextResponse.json({ success: false, error: "SYNC_PAYLOAD_INVALID" }, { status: 400 });
      const result = await callWebDiary("pushSnapshot", { cells: body.cells, records: body.records }, token);
      return NextResponse.json({ success: true, result });
    }
    if (action === "consent") {
      const result = await callWebDiary("setPreferences", {
        textSync: bool(body.textSync),
        imageSync: bool(body.imageSync),
        aiVision: bool(body.aiVision),
      }, token);
      return NextResponse.json({ success: true, result });
    }
    if (action === "space") {
      const usage = await callWebDiary("spaceStatus", {}, token);
      return NextResponse.json({ success: true, usage });
    }
    if (action === "unlink") {
      await callWebDiary("unlink", {}, token).catch(() => undefined);
      (await cookies()).delete(WEB_SESSION_COOKIE);
      return NextResponse.json({ success: true, linked: false });
    }
    return NextResponse.json({ success: false, error: "UNKNOWN_ACTION" }, { status: 400 });
  } catch (error) {
    const code = safeErrorCode(error);
    const status = code === "WEB_SESSION_REQUIRED" ? 401 : code.includes("CONSENT_REQUIRED") ? 403 : 400;
    return NextResponse.json({ success: false, error: code }, { status });
  }
}
