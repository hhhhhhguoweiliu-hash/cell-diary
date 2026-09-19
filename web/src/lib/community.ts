export type CommunityKind = "question" | "experience" | "protocol" | "result";
export type CommunityPost = { id: string; kind: CommunityKind; title: string; body: string; topic: string; author: string; createdAt: number; replyCount: number; isOwner: boolean; aiGenerated?: boolean };
export type CommunityReply = { id: string; body: string; author: string; createdAt: number; isOwner: boolean; aiGenerated?: boolean };
export type CommunityFeed = { items: CommunityPost[]; cursor: string; linked: boolean };
export type CommunityThread = { post: CommunityPost; replies: CommunityReply[]; cursor: string; linked: boolean };
export const communityKinds: Record<CommunityKind, string> = { question: "帮我看看", experience: "经验交流", protocol: "方法讨论", result: "后来怎样了" };
export const communityStarters: Record<CommunityKind, string> = {
  question: "观察到什么：\n细胞类型、代次与培养条件：\n最近做了什么：\n已经排查了什么：\n希望大家帮忙看：",
  experience: "遇到的问题：\n我的做法：\n适用条件和限制：\n仍不确定的地方：",
  protocol: "想讨论的方法：\n细胞类型和实验条件：\n与常规做法的差异：\n需要讨论的步骤：",
  result: "当时的问题：\n后来采取的操作：\n实际观察到的结果：\n能确认的结论与仍未确认的原因：",
};
export function communityError(error: unknown) {
  const code = error instanceof Error ? error.message : "";
  const messages: Record<string, string> = {
    WEB_SESSION_REQUIRED: "请先在跨端同步页连接小程序，再参与交流。",
    COMMUNITY_UNAVAILABLE: "社区服务正在准备中，稍后再试。你写的内容仍留在本页。",
    COMMUNITY_MODERATION_UNAVAILABLE: "内容检查暂时不可用，尚未发布。请稍后重试。",
    COMMUNITY_CONTENT_REJECTED: "内容未通过检查，请修改后重试。",
    COMMUNITY_RATE_LIMITED: "今天提交较多，请稍后再参与。",
    COMMUNITY_POST_NOT_FOUND: "这条内容不存在或已撤回。",
    COMMUNITY_ACCESS_DENIED: "你没有权限操作这条内容。",
    COMMUNITY_INPUT_INVALID: "请检查标题、正文和字数。",
    COMMUNITY_REQUEST_CONFLICT: "这次提交的内容已改变，请重新提交。",
    COMMUNITY_PUBLISH_CONSENT_REQUIRED: "请先确认只公开你选择的内容。",
  };
  return messages[code] || "暂时无法连接社区，请重试；未确认的提交不会显示为成功。";
}
export async function communityRequest<T>(body: Record<string, unknown>): Promise<T> {
  const response = await fetch("/api/community", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.error || "COMMUNITY_UNAVAILABLE");
  return result.result as T;
}

export function communityShareText(post: CommunityPost) {
  return `${post.aiGenerated ? "[含 AI 生成内容] " : ""}${post.title}`;
}
