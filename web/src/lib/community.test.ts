import { describe, expect, it } from "vitest";
import { communityShareText, type CommunityPost } from "./community";
describe("community sharing source label", () => {
  const post: CommunityPost = { id: "synthetic", kind: "question", title: "观察记录", body: "测试", topic: "", author: "同学", createdAt: 1, replyCount: 0, isOwner: false };
  it("keeps the AI declaration in native and clipboard share text", () => {
    expect(communityShareText({ ...post, aiGenerated: true })).toBe("[含 AI 生成内容] 观察记录");
    expect(communityShareText(post)).toBe("观察记录");
  });
});
