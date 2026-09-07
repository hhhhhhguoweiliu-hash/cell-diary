import type { RepositoryState } from "./models";

// Production starts empty. Fixtures must never become a user's identity or data.
export function createSeedState(): RepositoryState {
  return {
    schemaVersion: 1, revision: 1, activeUserId: "local-user",
    users: [{ id: "local-user", displayName: "本地用户", avatarInitials: "我", roleLabel: "本地工作台" }],
    labs: [], labMembers: [], mediaAssets: [], cells: [], records: [],
    helpCases: [], helpResponses: [], helpOutcomes: [], protocols: [],
    protocolVersions: [], protocolExecutions: [], protocolOutcomes: [], shareGrants: [],
  };
}
export function findSeedCell(id: string) {
  return createSeedState().cells.find((cell) => cell.id === id);
}
export function findSeedDiary(id: string) {
  return createSeedState().cells.find((cell) => cell.diaryId === id);
}
