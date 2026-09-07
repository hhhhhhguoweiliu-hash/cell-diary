import { describe, expect, it } from "vitest";
import { createSeedState } from "./test-fixture";
import {
  addCommunityComment,
  addProtocolVersion,
  completeProtocolExecution,
  createCommunityPost,
  createProtocol,
  forkProtocol,
  startProtocolExecution,
} from "./mutations";

describe("community mutations", () => {
  it("creates a linked post and comment without touching Cell data", () => {
    const seed = createSeedState();
    const withPost = createCommunityPost(seed, {
      kind: "experience",
      title: "传代后的观察",
      body: "先记录事实，再讨论判断。",
      tags: ["ARPE-19", "传代", "ARPE-19"],
      visibility: "lab",
      linkedCellId: "cell-arpe19",
    }, 1000);
    expect(withPost.cells).toEqual(seed.cells);
    expect(withPost.communityPosts?.[0]).toMatchObject({ id: "community-post-1000", linkedCellId: "cell-arpe19" });
    expect(withPost.communityPosts?.[0].tags).toEqual(["ARPE-19", "传代"]);

    const withComment = addCommunityComment(withPost, "community-post-1000", "补一个同倍率对照更好。", 1001);
    expect(withComment.communityComments?.[0]).toMatchObject({ postId: "community-post-1000", authorUserId: seed.activeUserId });
  });
});

describe("Protocol lifecycle", () => {
  it("creates versions, forks, runs and records an independent outcome", () => {
    const seed = createSeedState();
    const created = createProtocol(seed, {
      title: "测试 Protocol",
      cellLine: "ARPE-19",
      summary: "用于验证结构化流程。",
      visibility: "private",
      steps: [{ title: "观察", instruction: "记录汇合度" }],
    }, 2000);
    const protocolId = "protocol-2000";
    expect(created.protocols.find((item) => item.id === protocolId)?.currentVersionId).toBe("protocol-version-2000");

    const versioned = addProtocolVersion(created, protocolId, {
      changeNote: "增加复查",
      steps: [{ title: "观察", instruction: "记录汇合度" }, { title: "复查", instruction: "24 h 后复查" }],
    }, 2001);
    expect(versioned.protocolVersions.filter((item) => item.protocolId === protocolId)).toHaveLength(2);

    const forked = forkProtocol(versioned, protocolId, 2002);
    expect(forked.protocols.find((item) => item.id === "protocol-2002")).toMatchObject({ forkedFromProtocolId: protocolId, status: "draft", visibility: "private" });

    const running = startProtocolExecution(forked, protocolId, "cell-arpe19", 2003);
    expect(running.protocolExecutions.find((item) => item.id === "execution-2003")?.status).toBe("running");

    const completed = completeProtocolExecution(running, "execution-2003", { result: "successful", summary: "按计划完成。" }, 2004);
    expect(completed.protocolExecutions.find((item) => item.id === "execution-2003")?.status).toBe("completed");
    expect(completed.protocolOutcomes.find((item) => item.protocolExecutionId === "execution-2003")).toMatchObject({ result: "successful", summary: "按计划完成。" });
  });
});
