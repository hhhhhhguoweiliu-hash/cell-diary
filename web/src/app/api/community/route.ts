import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { callWebDiary, WEB_SESSION_COOKIE } from "@/lib/server/web-diary";

export const runtime = "nodejs";
const actions: Record<string, string> = { list: "communityList", get: "communityGet", publish: "communityPublish", reply: "communityReply", withdraw: "communityWithdraw", withdrawReply: "communityWithdrawReply", report: "communityReport" };
const fields = ["postId", "replyId", "requestId", "title", "body", "topic", "kind", "cursor", "mine", "unanswered", "publishConsent", "aiGenerated", "reason"];
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const expected = new URL(request.url);
  // Next's internal request URL can use localhost behind a reverse proxy.
  // Browsers cannot forge Host; never trust a client-supplied forwarded host.
  expected.host = request.headers.get("host") || expected.host;
  if (origin && origin !== expected.origin) return NextResponse.json({ success: false, error: "ORIGIN_DENIED" }, { status: 403 });
  let body: Record<string, unknown>;
  try {
    const raw = await request.text();
    if (raw.length > 16000) throw new Error("BODY_TOO_LARGE");
    body = JSON.parse(raw);
    if (!body || Array.isArray(body) || typeof body !== "object") throw new Error("INVALID_JSON");
  } catch { return NextResponse.json({ success: false, error: "COMMUNITY_INPUT_INVALID" }, { status: 400 }); }
  const key = typeof body.action === "string" ? body.action : "", action = Object.hasOwn(actions, key) ? actions[key] : "";
  if (!action) return NextResponse.json({ success: false, error: "UNKNOWN_ACTION" }, { status: 400 });
  const token = (await cookies()).get(WEB_SESSION_COOKIE)?.value || "";
  if (key !== "list" && key !== "get" && !token) return NextResponse.json({ success: false, error: "WEB_SESSION_REQUIRED" }, { status: 401 });
  // Do not forward client-supplied identity, session tokens or arbitrary actions.
  const payload = Object.fromEntries(fields.filter(field => Object.hasOwn(body, field)).map(field => [field, body[field]]));
  try {
    const result = await callWebDiary(action, payload, token);
    return NextResponse.json({ success: true, result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const raw = error instanceof Error ? error.message : "";
    const code = /^(COMMUNITY_[A-Z_]+|WEB_SESSION_REQUIRED)$/.test(raw) ? raw : "COMMUNITY_UNAVAILABLE";
    const status = code === "WEB_SESSION_REQUIRED" ? 401 : code === "COMMUNITY_POST_NOT_FOUND" ? 404 : code === "COMMUNITY_RATE_LIMITED" ? 429 : 400;
    return NextResponse.json({ success: false, error: code }, { status, headers: { "Cache-Control": "no-store" } });
  }
}
