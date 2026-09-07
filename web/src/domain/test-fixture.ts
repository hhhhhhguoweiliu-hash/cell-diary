import { createSeedState as emptyState } from "./seed";

// Synthetic test-only relationships; never imported by production components.
export function createSeedState() {
  const state = emptyState();
  state.cells.push({ id: "cell-arpe19", diaryId: "diary-arpe19", ownerUserId: state.activeUserId, displayName: "测试样本", cellLine: "测试细胞", passage: "1", condition: "测试条件", medium: "", experimentGroup: "", status: "active", visibility: "private", createdAt: 1, updatedAt: 1 });
  state.helpCases.push({ id: "help-arpe-rounding", ownerUserId: state.activeUserId, cellId: "cell-arpe19", question: "测试问题", contextSummary: "测试上下文", status: "open", visibility: "private", createdAt: 1, updatedAt: 1 });
  state.shareGrants.push({ id: "test-grant", resourceType: "diary", resourceId: "diary-arpe19", permissions: ["read"], tokenHash: "test-only", createdByUserId: state.activeUserId, developmentToken: "demo-arpe-share", createdAt: 1, expiresAt: Date.UTC(2026, 8, 1) });
  state.protocols.push({ id: "protocol-arpe-maintenance", ownerUserId: state.activeUserId, title: "测试 Protocol", cellLine: "ARPE-19", summary: "合成测试", visibility: "private", status: "draft", currentVersionId: "test-version", createdAt: 1, updatedAt: 1 });
  state.mediaAssets.push({ id: "test-image", ownerUserId: state.activeUserId, kind: "microscope-image", url: "/synthetic-test-only.png", alt: "合成测试", width: 1, height: 1, capturedAt: 1 });
  state.records.push({ id: "record-arpe-d6", cellId: "cell-arpe19", authorUserId: state.activeUserId, kind: "observation", observedAt: 1, passage: "1", morphology: "测试形态", operation: "观察", note: "合成记录", mediaAssetIds: ["test-image"], visibility: "private" });
  return state;
}
