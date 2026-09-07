export type EpochMillis = number;
export type Visibility = "private" | "members" | "lab" | "public";

export interface User {
  id: string;
  displayName: string;
  avatarInitials: string;
  roleLabel: string;
}

export interface Lab {
  id: string;
  name: string;
  ownerUserId: string;
  description: string;
  createdAt: EpochMillis;
}

export interface LabMember {
  id: string;
  labId: string;
  userId: string;
  role: "owner" | "mentor" | "member";
  joinedAt: EpochMillis;
}

export interface MediaAsset {
  id: string;
  ownerUserId: string;
  kind: "microscope-image";
  url: string;
  alt: string;
  width: number;
  height: number;
  capturedAt: EpochMillis;
}

export interface Cell {
  id: string;
  legacyId?: string;
  ownerUserId: string;
  labId?: string;
  diaryId: string;
  displayName: string;
  cellLine: string;
  passage: string;
  condition: string;
  medium: string;
  experimentGroup: string;
  status: "active" | "attention" | "archived";
  visibility: Visibility;
  latestConfluence?: number;
  coverAssetId?: string;
  createdAt: EpochMillis;
  updatedAt: EpochMillis;
}

export type RecordKind = "observation" | "medium-change" | "passage" | "treatment";

export interface RecordEntry {
  id: string;
  legacyId?: string;
  cellId: string;
  authorUserId: string;
  kind: RecordKind;
  observedAt: EpochMillis;
  passage: string;
  confluence?: number;
  morphology: string;
  operation: string;
  note: string;
  mediaAssetIds: string[];
  visibility: Visibility;
}

export interface HelpAppliedAction {
  summary: string;
  adoptedResponseIds: string[];
  recordedAt: EpochMillis;
}

export interface HelpCase {
  id: string;
  legacyId?: string;
  ownerUserId: string;
  cellId: string;
  recordId?: string;
  labId?: string;
  question: string;
  contextSummary: string;
  status: "open" | "resolved" | "closed";
  visibility: Visibility;
  appliedAction?: HelpAppliedAction;
  createdAt: EpochMillis;
  updatedAt: EpochMillis;
}

export interface HelpResponse {
  id: string;
  helpCaseId: string;
  responderUserId: string;
  judgment: "normal" | "watch" | "abnormal" | "unclear";
  suggestions: string[];
  note: string;
  confidence: number;
  createdAt: EpochMillis;
}

export interface HelpOutcome {
  id: string;
  helpCaseId: string;
  ownerUserId: string;
  result: "recovered" | "improved" | "unchanged" | "worse" | "contamination" | "other" | "unknown";
  adoptedResponseIds: string[];
  actionsActuallyTaken: string[];
  followUpRecordIds: string[];
  note: string;
  resolvedAt: EpochMillis;
}

export interface Protocol {
  id: string;
  ownerUserId: string;
  labId?: string;
  title: string;
  cellLine: string;
  summary: string;
  visibility: Visibility;
  status: "draft" | "published" | "archived";
  currentVersionId: string;
  forkedFromProtocolId?: string;
  createdAt: EpochMillis;
  updatedAt: EpochMillis;
}

export interface ProtocolStep {
  id: string;
  order: number;
  title: string;
  instruction: string;
  expectedDurationMinutes?: number;
  caution?: string;
}

export interface ProtocolVersion {
  id: string;
  protocolId: string;
  authorUserId: string;
  version: number;
  changeNote: string;
  steps: ProtocolStep[];
  createdAt: EpochMillis;
}

export interface ProtocolExecution {
  id: string;
  protocolId: string;
  protocolVersionId: string;
  cellId: string;
  ownerUserId: string;
  status: "planned" | "running" | "completed" | "abandoned";
  startedAt?: EpochMillis;
  completedAt?: EpochMillis;
  recordIds: string[];
  modifications: string[];
  outcomeSummary?: string;
}

export interface ProtocolOutcome {
  id: string;
  protocolExecutionId: string;
  ownerUserId: string;
  result: "successful" | "partial" | "failed" | "unknown";
  summary: string;
  evidenceRecordIds: string[];
  completedAt: EpochMillis;
}

export type CommunityPostKind = "question" | "experience" | "protocol" | "result";

export interface CommunityPost {
  id: string;
  authorUserId: string;
  kind: CommunityPostKind;
  title: string;
  body: string;
  tags: string[];
  visibility: "lab" | "public";
  linkedCellId?: string;
  linkedHelpCaseId?: string;
  linkedProtocolId?: string;
  createdAt: EpochMillis;
  updatedAt: EpochMillis;
}

export interface CommunityComment {
  id: string;
  postId: string;
  authorUserId: string;
  body: string;
  createdAt: EpochMillis;
}

export interface ShareGrant {
  id: string;
  resourceType: "diary" | "help_case";
  resourceId: string;
  permissions: Array<"read" | "respond">;
  tokenHash: string;
  createdByUserId: string;
  expiresAt?: EpochMillis;
  revokedAt?: EpochMillis;
  createdAt: EpochMillis;
}

export interface DevelopmentShareGrant extends ShareGrant {
  developmentToken: string;
}

export interface RepositoryData {
  activeUserId: string;
  users: User[];
  labs: Lab[];
  labMembers: LabMember[];
  mediaAssets: MediaAsset[];
  cells: Cell[];
  records: RecordEntry[];
  helpCases: HelpCase[];
  helpResponses: HelpResponse[];
  helpOutcomes: HelpOutcome[];
  protocols: Protocol[];
  protocolVersions: ProtocolVersion[];
  protocolExecutions: ProtocolExecution[];
  protocolOutcomes: ProtocolOutcome[];
  communityPosts?: CommunityPost[];
  communityComments?: CommunityComment[];
  shareGrants: DevelopmentShareGrant[];
}

export interface RepositoryState extends RepositoryData {
  schemaVersion: 1;
  revision: number;
}
