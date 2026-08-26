import type { DevelopmentShareGrant, EpochMillis, RepositoryState, Visibility } from "./models";

export interface AccessDecision {
  allowed: boolean;
  reason: "public" | "share-grant" | "missing-grant" | "expired-grant" | "revoked-grant";
}

function grantDecision(grant: DevelopmentShareGrant | undefined, now: EpochMillis): AccessDecision {
  if (!grant) return { allowed: false, reason: "missing-grant" };
  if (grant.revokedAt) return { allowed: false, reason: "revoked-grant" };
  if (grant.expiresAt && grant.expiresAt <= now) return { allowed: false, reason: "expired-grant" };
  return { allowed: true, reason: "share-grant" };
}

export function canReadDiary(
  state: RepositoryState,
  diaryId: string,
  presentedDevelopmentToken: string,
  now: EpochMillis = Date.now(),
): AccessDecision {
  const cell = state.cells.find((item) => item.diaryId === diaryId);
  if (!cell) return { allowed: false, reason: "missing-grant" };
  if (cell.visibility === "public") return { allowed: true, reason: "public" };
  const grant = state.shareGrants.find(
    (item) =>
      item.resourceType === "diary" &&
      item.resourceId === diaryId &&
      item.permissions.includes("read") &&
      item.developmentToken === presentedDevelopmentToken,
  );
  return grantDecision(grant, now);
}

export function visibilityLabel(value: Visibility) {
  return { private: "仅自己", members: "指定成员", lab: "课题组", public: "公开" }[value];
}
