import { createSeedState as emptyState } from "./seed";

// Synthetic test-only relationships; never imported by production components.
export function createSeedState() {
  const state = emptyState();
  state.cells.push({ id: "cell-arpe19", diaryId: "diary-arpe19", ownerUserId: state.activeUserId, displayName: "测试样本", cellLine: "测试细胞", passage: "1", condition: "测试条件", medium: "", experimentGroup: "", status: "active", visibility: "private", createdAt: 1, updatedAt: 1 });
  state.helpCases.push({ id: "help-arpe-rounding", ownerUserId: state.activeUserId, cellId: "cell-arpe19", question: "测试问题", contextSummary: "测试上下文", status: "open", visibility: "private", createdAt: 1, updatedAt: 1 });
  state.shareGrants.push({ id: "test-grant", resourceType: "diary", resourceId: "diary-arpe19", permissions: ["read"], tokenHash: "test-only", createdByUserId: state.activeUserId, developmentToken: "demo-arpe-share", createdAt: 1, expiresAt: Date.UTC(2026, 8, 1) });
  return state;
}
