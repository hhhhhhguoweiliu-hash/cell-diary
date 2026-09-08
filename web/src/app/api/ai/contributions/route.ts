import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { MAX_AI_VISION_IMAGES } from "@/lib/ai-vision";
import { callWebDiary, safeErrorCode, WEB_SESSION_COOKIE, type WebDiaryUsage } from "@/lib/server/web-diary";

export const runtime = "nodejs";

type ContributionItem = {
  fileID: string;
  consentAt: number;
  revokedAt: number;
  reviewStatus: "pending" | "approved" | "rejected";
  proposedRewardCredits: number;
  rewardedCredits: number;
};
type SnapshotForContribution = { records?: Array<{ imageMeta?: Array<{ cloudFileID?: unknown }> }> };

async function token() {
  return (await cookies()).get(WEB_SESSION_COOKIE)?.value || "";
}

async function recordCloudFileIDs(sessionToken: string) {
  const snapshot = await callWebDiary<SnapshotForContribution>("snapshot", {}, sessionToken);
  const ids = new Set<string>();
  for (const record of snapshot.records || []) {
    for (const meta of record.imageMeta || []) {
      if (typeof meta.cloudFileID === "string" && meta.cloudFileID) ids.add(meta.cloudFileID);
    }
  }
  return ids;
}

export async function GET() {
  const sessionToken = await token();
  if (!sessionToken) return NextResponse.json({ success: false, error: "WEB_SESSION_REQUIRED" }, { status: 401 });
  try {
    const result = await callWebDiary<{ items: ContributionItem[] }>("contributionStatus", {}, sessionToken);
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
  const fileIDs = [...new Set(Array.isArray(body.fileIDs) ? body.fileIDs.filter((item): item is string => typeof item === "string" && Boolean(item.trim())).map((item) => item.trim()) : [])];
  if (!fileIDs.length) return NextResponse.json({ success: false, error: "TRAINING_IMAGE_REQUIRED" }, { status: 400 });
  if (fileIDs.length > MAX_AI_VISION_IMAGES) return NextResponse.json({ success: false, error: "TRAINING_IMAGE_COUNT_EXCEEDED" }, { status: 400 });

  try {
    if (action === "contribute") {
      const owned = await recordCloudFileIDs(sessionToken);
      if (fileIDs.some((fileID) => !owned.has(fileID))) {
        return NextResponse.json({ success: false, error: "TRAINING_IMAGE_ACCESS_DENIED" }, { status: 403 });
      }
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
    const status = code.includes("CONSENT_REQUIRED") || code.includes("ACCESS_DENIED") ? 403 : 400;
    return NextResponse.json({ success: false, error: code }, { status });
  }
}
