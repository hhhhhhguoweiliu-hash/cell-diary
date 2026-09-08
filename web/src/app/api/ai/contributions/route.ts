import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { callWebDiary, safeErrorCode, WEB_SESSION_COOKIE, type WebDiaryUsage } from "@/lib/server/web-diary";

export const runtime = "nodejs";

async function token() {
  return (await cookies()).get(WEB_SESSION_COOKIE)?.value || "";
}

export async function GET() {
  const sessionToken = await token();
  if (!sessionToken) return NextResponse.json({ success: false, error: "WEB_SESSION_REQUIRED" }, { status: 401 });
  try {
    const result = await callWebDiary<{ items: Array<{ fileID: string; consentAt: number; revokedAt: number; rewardedCredits: number }> }>("contributionStatus", {}, sessionToken);
    const usage = await callWebDiary<WebDiaryUsage>("spaceStatus", {}, sessionToken);
    return NextResponse.json({ success: true, ...result, usage });
  } catch (error) {
    return NextResponse.json({ success: false, error: safeErrorCode(error) }, { status: 400 });
  }
}

export async function POST(request: Request) {
  const sessionToken = await token();
  if (!sessionToken) return NextResponse.json({ success: false, error: "WEB_SESSION_REQUIRED" }, { status: 401 });
  let body: { action?: unknown; fileIDs?: unknown };
  try { body = await request.json() as { action?: unknown; fileIDs?: unknown }; }
  catch { return NextResponse.json({ success: false, error: "INVALID_JSON" }, { status: 400 }); }
  const action = typeof body.action === "string" ? body.action : "";
  const fileIDs = Array.isArray(body.fileIDs) ? body.fileIDs.filter((item): item is string => typeof item === "string") : [];
  try {
    if (action === "contribute") {
      const result = await callWebDiary("contributeImages", { fileIDs, trainingConsent: true }, sessionToken);
      return NextResponse.json({ success: true, result });
    }
    if (action === "revoke") {
      const result = await callWebDiary("revokeContribution", { fileIDs }, sessionToken);
      return NextResponse.json({ success: true, result });
    }
    return NextResponse.json({ success: false, error: "UNKNOWN_ACTION" }, { status: 400 });
  } catch (error) {
    const code = safeErrorCode(error);
    const status = code.includes("CONSENT_REQUIRED") ? 403 : 400;
    return NextResponse.json({ success: false, error: code }, { status });
  }
}
