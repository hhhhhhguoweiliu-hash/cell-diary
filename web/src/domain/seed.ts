import type { RepositoryState } from "./models";

const day = (offset: number, hour = 9) => Date.UTC(2026, 7, 18 + offset, hour, 0, 0);

export function createSeedState(): RepositoryState {
  return {
    schemaVersion: 1,
    revision: 1,
    activeUserId: "user-liu",
    users: [
      { id: "user-liu", displayName: "刘国威", avatarInitials: "刘", roleLabel: "开发数据身份" },
      { id: "user-chen", displayName: "陈同学", avatarInitials: "陈", roleLabel: "实验组成员" },
      { id: "user-wang", displayName: "王师姐", avatarInitials: "王", roleLabel: "课题组带教" },
    ],
    labs: [
      {
        id: "lab-retina",
        name: "视网膜细胞实验组",
        ownerUserId: "user-wang",
        description: "把一次答疑变成全组可复用的实验经验。",
        createdAt: day(-120),
      },
    ],
    labMembers: [
      { id: "member-liu", labId: "lab-retina", userId: "user-liu", role: "member", joinedAt: day(-80) },
      { id: "member-chen", labId: "lab-retina", userId: "user-chen", role: "member", joinedAt: day(-55) },
      { id: "member-wang", labId: "lab-retina", userId: "user-wang", role: "owner", joinedAt: day(-120) },
    ],
    mediaAssets: [
      { id: "media-arpe-d1", ownerUserId: "user-liu", kind: "microscope-image", url: "/micrographs/arpe19-day1.svg", alt: "ARPE-19 第一天显微图示意", width: 1200, height: 900, capturedAt: day(0) },
      { id: "media-arpe-d3", ownerUserId: "user-liu", kind: "microscope-image", url: "/micrographs/arpe19-day3.svg", alt: "ARPE-19 第三天显微图示意", width: 1200, height: 900, capturedAt: day(2) },
      { id: "media-arpe-d6", ownerUserId: "user-liu", kind: "microscope-image", url: "/micrographs/arpe19-day6.svg", alt: "ARPE-19 第六天显微图示意", width: 1200, height: 900, capturedAt: day(5) },
      { id: "media-hek-d2", ownerUserId: "user-liu", kind: "microscope-image", url: "/micrographs/hek293t-day2.svg", alt: "HEK293T 第二天显微图示意", width: 1200, height: 900, capturedAt: day(4) },
    ],
    cells: [
      {
        id: "cell-arpe19",
        legacyId: "legacy-cell-arpe19",
        ownerUserId: "user-liu",
        labId: "lab-retina",
        diaryId: "diary-arpe19",
        displayName: "缺氧处理前的 ARPE-19",
        cellLine: "ARPE-19",
        passage: "24",
        condition: "37°C · 5% CO₂",
        medium: "DMEM/F12 + 10% FBS",
        experimentGroup: "对照组",
        status: "attention",
        visibility: "private",
        latestConfluence: 68,
        coverAssetId: "media-arpe-d6",
        createdAt: day(0),
        updatedAt: day(5),
      },
      {
        id: "cell-hek293t",
        ownerUserId: "user-liu",
        labId: "lab-retina",
        diaryId: "diary-hek293t",
        displayName: "转染预备 HEK293T",
        cellLine: "HEK293T",
        passage: "17",
        condition: "37°C · 5% CO₂",
        medium: "High glucose DMEM + 10% FBS",
        experimentGroup: "转染组",
        status: "active",
        visibility: "private",
        latestConfluence: 52,
        coverAssetId: "media-hek-d2",
        createdAt: day(3),
        updatedAt: day(5, 16),
      },
      {
        id: "cell-rpe1",
        ownerUserId: "user-chen",
        labId: "lab-retina",
        diaryId: "diary-rpe1",
        displayName: "师妹的 RPE-1 恢复观察",
        cellLine: "hTERT RPE-1",
        passage: "13",
        condition: "37°C · 5% CO₂",
        medium: "DMEM/F12 + 10% FBS",
        experimentGroup: "恢复观察",
        status: "active",
        visibility: "private",
        latestConfluence: 61,
        createdAt: day(-5),
        updatedAt: day(4),
      },
    ],
    records: [
      { id: "record-arpe-d1", cellId: "cell-arpe19", authorUserId: "user-liu", kind: "passage", observedAt: day(0), passage: "24", confluence: 22, morphology: "刚贴壁，局部细胞偏圆", operation: "传代", note: "按 1:3 接种，开始连续记录。", mediaAssetIds: ["media-arpe-d1"], visibility: "private" },
      { id: "record-arpe-d2", cellId: "cell-arpe19", authorUserId: "user-liu", kind: "observation", observedAt: day(1), passage: "24", confluence: 36, morphology: "逐渐铺展，边界清楚", operation: "观察拍照", note: "没有额外处理。", mediaAssetIds: [], visibility: "private" },
      { id: "record-arpe-d3", cellId: "cell-arpe19", authorUserId: "user-liu", kind: "medium-change", observedAt: day(2), passage: "24", confluence: 48, morphology: "整体均匀，少量细胞偏亮", operation: "换液", note: "换液后继续观察异常区域。", mediaAssetIds: ["media-arpe-d3"], visibility: "private" },
      { id: "record-arpe-d5", cellId: "cell-arpe19", authorUserId: "user-liu", kind: "treatment", observedAt: day(4), passage: "24", confluence: 62, morphology: "局部变圆，边缘区域密度不均", operation: "缺氧处理前观察", note: "建立 Help Case，请同组判断是否先继续观察。", mediaAssetIds: [], visibility: "private" },
      { id: "record-arpe-d6", cellId: "cell-arpe19", authorUserId: "user-liu", kind: "observation", observedAt: day(5), passage: "24", confluence: 68, morphology: "换液后大部分重新铺开", operation: "复查拍照", note: "按建议换液并观察，准备补 Outcome。", mediaAssetIds: ["media-arpe-d6"], visibility: "private" },
      { id: "record-hek-d2", cellId: "cell-hek293t", authorUserId: "user-liu", kind: "observation", observedAt: day(5, 16), passage: "17", confluence: 52, morphology: "分布均匀，形态稳定", operation: "观察拍照", note: "预计明天达到转染窗口。", mediaAssetIds: ["media-hek-d2"], visibility: "private" },
    ],
    helpCases: [
      {
        id: "help-arpe-rounding",
        ownerUserId: "user-liu",
        cellId: "cell-arpe19",
        recordId: "record-arpe-d5",
        labId: "lab-retina",
        question: "传代后局部细胞持续偏圆，需要现在处理吗？",
        contextSummary: "ARPE-19 · P24 · 传代第 5 天 · 62% 汇合 · 对照组 · 缺氧处理前",
        status: "open",
        visibility: "lab",
        appliedAction: { summary: "换液后继续观察 24 小时，并补拍同一区域。", adoptedResponseIds: ["response-wang"], recordedAt: day(4, 18) },
        createdAt: day(4, 10),
        updatedAt: day(4, 18),
      },
      {
        id: "help-rpe1-recovery",
        ownerUserId: "user-chen",
        cellId: "cell-rpe1",
        labId: "lab-retina",
        question: "冻存复苏后贴壁慢，是否需要立刻更换培养基？",
        contextSummary: "hTERT RPE-1 · P13 · 复苏后 18 h · 35% 汇合",
        status: "resolved",
        visibility: "lab",
        appliedAction: { summary: "延后到 24 h 轻柔换液。", adoptedResponseIds: ["response-liu"], recordedAt: day(-2) },
        createdAt: day(-3),
        updatedAt: day(1),
      },
      {
        id: "help-rpe1-edge",
        ownerUserId: "user-chen",
        cellId: "cell-rpe1",
        labId: "lab-retina",
        question: "边缘区域细胞间隙变大，建议继续观察还是先排查操作？",
        contextSummary: "hTERT RPE-1 · P13 · 61% 汇合 · 恢复观察 · 最近一次轻柔换液",
        status: "open",
        visibility: "lab",
        createdAt: day(5, 11),
        updatedAt: day(5, 11),
      },
    ],
    helpResponses: [
      { id: "response-wang", helpCaseId: "help-arpe-rounding", responderUserId: "user-wang", judgment: "watch", suggestions: ["换液后再看", "补拍同一区域"], note: "更像传代后的恢复差异，先不要做确定性污染判断。", confidence: 0.65, createdAt: day(4, 12) },
      { id: "response-chen", helpCaseId: "help-arpe-rounding", responderUserId: "user-chen", judgment: "unclear", suggestions: ["检查培养条件"], note: "图像信息还不够，建议保留同倍率对比。", confidence: 0.35, createdAt: day(4, 14) },
      { id: "response-liu", helpCaseId: "help-rpe1-recovery", responderUserId: "user-liu", judgment: "watch", suggestions: ["继续观察", "24 h 后换液"], note: "我上次同批也贴壁较慢，建议先避免频繁扰动。", confidence: 0.6, createdAt: day(-2, 10) },
    ],
    helpOutcomes: [
      { id: "outcome-rpe1", helpCaseId: "help-rpe1-recovery", ownerUserId: "user-chen", result: "recovered", adoptedResponseIds: ["response-liu"], actionsActuallyTaken: ["24 h 后轻柔换液"], followUpRecordIds: [], note: "第二天铺展明显改善，没有追加处理。", resolvedAt: day(1) },
    ],
    protocols: [
      { id: "protocol-arpe-maintenance", ownerUserId: "user-wang", labId: "lab-retina", title: "ARPE-19 常规维持与传代", cellLine: "ARPE-19", summary: "从真实执行记录中整理的组内草案，尚未作为统一 SOP。", visibility: "lab", status: "published", currentVersionId: "protocol-version-2", createdAt: day(-90), updatedAt: day(-7) },
    ],
    protocolVersions: [
      { id: "protocol-version-1", protocolId: "protocol-arpe-maintenance", authorUserId: "user-wang", version: 1, changeNote: "初始组内草稿", steps: [{ id: "p1s1", order: 1, title: "观察", instruction: "观察汇合度" }, { id: "p1s2", order: 2, title: "消化", instruction: "按实验室 SOP 消化" }, { id: "p1s3", order: 3, title: "记录", instruction: "记录接种比例与 Passage" }, { id: "p1s4", order: 4, title: "复查", instruction: "24 h 复查贴壁" }], createdAt: day(-90) },
      { id: "protocol-version-2", protocolId: "protocol-arpe-maintenance", authorUserId: "user-wang", version: 2, changeNote: "补充传代后 24 h 的观察节点", steps: [{ id: "p2s1", order: 1, title: "观察", instruction: "记录传代前汇合度" }, { id: "p2s2", order: 2, title: "消化", instruction: "按实验室 SOP 消化" }, { id: "p2s3", order: 3, title: "记录", instruction: "记录接种比例与 Passage" }, { id: "p2s4", order: 4, title: "早期复查", instruction: "6–8 h 观察贴壁" }, { id: "p2s5", order: 5, title: "次日复查", instruction: "24 h 记录形态与汇合度" }], createdAt: day(-7) },
    ],
    protocolExecutions: [
      { id: "execution-arpe-p23", protocolId: "protocol-arpe-maintenance", protocolVersionId: "protocol-version-1", cellId: "cell-arpe19", ownerUserId: "user-wang", status: "completed", startedAt: day(-30), completedAt: day(-23), recordIds: [], modifications: [], outcomeSummary: "完成一轮维持培养，形成 V2 的观察节点。" },
      { id: "execution-arpe-p24", protocolId: "protocol-arpe-maintenance", protocolVersionId: "protocol-version-2", cellId: "cell-arpe19", ownerUserId: "user-liu", status: "running", startedAt: day(0), recordIds: ["record-arpe-d1", "record-arpe-d2", "record-arpe-d3", "record-arpe-d5", "record-arpe-d6"], modifications: [] },
    ],
    protocolOutcomes: [
      { id: "protocol-outcome-arpe-p23", protocolExecutionId: "execution-arpe-p23", ownerUserId: "user-wang", result: "successful", summary: "培养状态稳定；24 h 观察节点被保留进下一版本。", evidenceRecordIds: [], completedAt: day(-23) },
    ],
    shareGrants: [
      { id: "grant-diary-arpe", resourceType: "diary", resourceId: "diary-arpe19", permissions: ["read"], tokenHash: "dev-only-not-a-production-token-hash", createdByUserId: "user-liu", developmentToken: "demo-arpe-share", createdAt: day(5), expiresAt: day(35) },
      { id: "grant-help-arpe", resourceType: "help_case", resourceId: "help-arpe-rounding", permissions: ["read", "respond"], tokenHash: "dev-only-not-a-production-token-hash", createdByUserId: "user-liu", developmentToken: "demo-help-share", createdAt: day(4), expiresAt: day(34) },
    ],
  };
}

export function findSeedCell(id: string) {
  return createSeedState().cells.find((cell) => cell.id === id);
}

export function findSeedDiary(id: string) {
  return createSeedState().cells.find((cell) => cell.diaryId === id);
}
