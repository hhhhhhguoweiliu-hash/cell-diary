import type {
  CommunityComment,
  CommunityPost,
  HelpOutcome,
  HelpResponse,
  Protocol,
  ProtocolOutcome,
  ProtocolStep,
  ProtocolVersion,
  RepositoryState,
  Visibility,
} from "./models";

function nextRevision(state: RepositoryState): RepositoryState {
  return { ...state, revision: state.revision + 1 };
}

function requiredText(value: string, code: string) {
  const text = value.trim();
  if (!text) throw new Error(code);
  return text;
}

function normalizedSteps(
  steps: Array<{ title: string; instruction: string; expectedDurationMinutes?: number; caution?: string }>,
  seed: number,
): ProtocolStep[] {
  const next = steps
    .map((step, index) => ({
      id: `protocol-step-${seed}-${index + 1}`,
      order: index + 1,
      title: step.title.trim(),
      instruction: step.instruction.trim(),
      ...(Number.isFinite(step.expectedDurationMinutes) && Number(step.expectedDurationMinutes) >= 0
        ? { expectedDurationMinutes: Number(step.expectedDurationMinutes) }
        : {}),
      ...(step.caution?.trim() ? { caution: step.caution.trim() } : {}),
    }))
    .filter((step) => step.title && step.instruction);
  if (!next.length) throw new Error("PROTOCOL_STEPS_REQUIRED");
  return next;
}

export function addHelpResponse(
  state: RepositoryState,
  input: Omit<HelpResponse, "id" | "createdAt" | "responderUserId">,
  now = Date.now(),
): RepositoryState {
  const item: HelpResponse = {
    ...input,
    id: `response-${now}`,
    responderUserId: state.activeUserId,
    createdAt: now,
  };
  return nextRevision({ ...state, helpResponses: [...state.helpResponses, item] });
}

export function recordHelpAction(
  state: RepositoryState,
  helpCaseId: string,
  summary: string,
  adoptedResponseIds: string[],
  now = Date.now(),
): RepositoryState {
  const helpCases = state.helpCases.map((item) =>
    item.id === helpCaseId
      ? {
          ...item,
          status: "open" as const,
          appliedAction: { summary, adoptedResponseIds, recordedAt: now },
          updatedAt: now,
        }
      : item,
  );
  return nextRevision({ ...state, helpCases });
}

export function resolveHelpCase(
  state: RepositoryState,
  input: Omit<HelpOutcome, "id" | "resolvedAt" | "ownerUserId">,
  now = Date.now(),
): RepositoryState {
  const outcome: HelpOutcome = {
    ...input,
    id: `outcome-${now}`,
    ownerUserId: state.activeUserId,
    resolvedAt: now,
  };
  const helpCases = state.helpCases.map((item) =>
    item.id === input.helpCaseId ? { ...item, status: "resolved" as const, updatedAt: now } : item,
  );
  return nextRevision({ ...state, helpCases, helpOutcomes: [...state.helpOutcomes, outcome] });
}

export function createCommunityPost(
  state: RepositoryState,
  input: {
    kind: CommunityPost["kind"];
    title: string;
    body: string;
    tags?: string[];
    visibility: CommunityPost["visibility"];
    linkedCellId?: string;
    linkedHelpCaseId?: string;
    linkedProtocolId?: string;
  },
  now = Date.now(),
): RepositoryState {
  const post: CommunityPost = {
    id: `community-post-${now}`,
    authorUserId: state.activeUserId,
    kind: input.kind,
    title: requiredText(input.title, "COMMUNITY_TITLE_REQUIRED"),
    body: requiredText(input.body, "COMMUNITY_BODY_REQUIRED"),
    tags: [...new Set((input.tags ?? []).map((item) => item.trim()).filter(Boolean))].slice(0, 8),
    visibility: input.visibility,
    ...(input.linkedCellId ? { linkedCellId: input.linkedCellId } : {}),
    ...(input.linkedHelpCaseId ? { linkedHelpCaseId: input.linkedHelpCaseId } : {}),
    ...(input.linkedProtocolId ? { linkedProtocolId: input.linkedProtocolId } : {}),
    createdAt: now,
    updatedAt: now,
  };
  return nextRevision({ ...state, communityPosts: [...(state.communityPosts ?? []), post] });
}

export function addCommunityComment(
  state: RepositoryState,
  postId: string,
  body: string,
  now = Date.now(),
): RepositoryState {
  if (!(state.communityPosts ?? []).some((post) => post.id === postId)) throw new Error("COMMUNITY_POST_NOT_FOUND");
  const comment: CommunityComment = {
    id: `community-comment-${now}`,
    postId,
    authorUserId: state.activeUserId,
    body: requiredText(body, "COMMUNITY_COMMENT_REQUIRED"),
    createdAt: now,
  };
  return nextRevision({ ...state, communityComments: [...(state.communityComments ?? []), comment] });
}

export function createProtocol(
  state: RepositoryState,
  input: {
    title: string;
    cellLine: string;
    summary: string;
    visibility: Visibility;
    status?: Protocol["status"];
    labId?: string;
    steps: Array<{ title: string; instruction: string; expectedDurationMinutes?: number; caution?: string }>;
  },
  now = Date.now(),
): RepositoryState {
  const protocolId = `protocol-${now}`;
  const versionId = `protocol-version-${now}`;
  const version: ProtocolVersion = {
    id: versionId,
    protocolId,
    authorUserId: state.activeUserId,
    version: 1,
    changeNote: "初始版本",
    steps: normalizedSteps(input.steps, now),
    createdAt: now,
  };
  const protocol: Protocol = {
    id: protocolId,
    ownerUserId: state.activeUserId,
    ...(input.labId ? { labId: input.labId } : {}),
    title: requiredText(input.title, "PROTOCOL_TITLE_REQUIRED"),
    cellLine: requiredText(input.cellLine, "PROTOCOL_CELL_LINE_REQUIRED"),
    summary: requiredText(input.summary, "PROTOCOL_SUMMARY_REQUIRED"),
    visibility: input.visibility,
    status: input.status ?? "draft",
    currentVersionId: versionId,
    createdAt: now,
    updatedAt: now,
  };
  return nextRevision({
    ...state,
    protocols: [...state.protocols, protocol],
    protocolVersions: [...state.protocolVersions, version],
  });
}

export function addProtocolVersion(
  state: RepositoryState,
  protocolId: string,
  input: {
    changeNote: string;
    steps: Array<{ title: string; instruction: string; expectedDurationMinutes?: number; caution?: string }>;
  },
  now = Date.now(),
): RepositoryState {
  const protocol = state.protocols.find((item) => item.id === protocolId);
  if (!protocol) throw new Error("PROTOCOL_NOT_FOUND");
  const latestVersion = Math.max(0, ...state.protocolVersions.filter((item) => item.protocolId === protocolId).map((item) => item.version));
  const version: ProtocolVersion = {
    id: `protocol-version-${now}`,
    protocolId,
    authorUserId: state.activeUserId,
    version: latestVersion + 1,
    changeNote: requiredText(input.changeNote, "PROTOCOL_CHANGE_NOTE_REQUIRED"),
    steps: normalizedSteps(input.steps, now),
    createdAt: now,
  };
  const protocols = state.protocols.map((item) =>
    item.id === protocolId ? { ...item, currentVersionId: version.id, updatedAt: now } : item,
  );
  return nextRevision({ ...state, protocols, protocolVersions: [...state.protocolVersions, version] });
}

export function forkProtocol(state: RepositoryState, protocolId: string, now = Date.now()): RepositoryState {
  const source = state.protocols.find((item) => item.id === protocolId);
  if (!source) throw new Error("PROTOCOL_NOT_FOUND");
  const sourceVersion = state.protocolVersions.find((item) => item.id === source.currentVersionId);
  if (!sourceVersion) throw new Error("PROTOCOL_VERSION_NOT_FOUND");
  const forkId = `protocol-${now}`;
  const versionId = `protocol-version-${now}`;
  const protocol: Protocol = {
    ...source,
    id: forkId,
    ownerUserId: state.activeUserId,
    title: `${source.title} · Fork`,
    visibility: "private",
    status: "draft",
    currentVersionId: versionId,
    forkedFromProtocolId: source.id,
    createdAt: now,
    updatedAt: now,
  };
  const version: ProtocolVersion = {
    id: versionId,
    protocolId: forkId,
    authorUserId: state.activeUserId,
    version: 1,
    changeNote: `Fork 自 ${source.title}`,
    steps: sourceVersion.steps.map((step, index) => ({ ...step, id: `protocol-step-${now}-${index + 1}`, order: index + 1 })),
    createdAt: now,
  };
  return nextRevision({ ...state, protocols: [...state.protocols, protocol], protocolVersions: [...state.protocolVersions, version] });
}

export function startProtocolExecution(
  state: RepositoryState,
  protocolId: string,
  cellId: string,
  now = Date.now(),
): RepositoryState {
  const protocol = state.protocols.find((item) => item.id === protocolId);
  if (!protocol) throw new Error("PROTOCOL_NOT_FOUND");
  if (!state.cells.some((item) => item.id === cellId)) throw new Error("CELL_NOT_FOUND");
  return nextRevision({
    ...state,
    protocolExecutions: [
      ...state.protocolExecutions,
      {
        id: `execution-${now}`,
        protocolId,
        protocolVersionId: protocol.currentVersionId,
        cellId,
        ownerUserId: state.activeUserId,
        status: "running",
        startedAt: now,
        recordIds: [],
        modifications: [],
      },
    ],
  });
}

export function completeProtocolExecution(
  state: RepositoryState,
  executionId: string,
  input: {
    result: ProtocolOutcome["result"];
    summary: string;
    evidenceRecordIds?: string[];
  },
  now = Date.now(),
): RepositoryState {
  const execution = state.protocolExecutions.find((item) => item.id === executionId);
  if (!execution) throw new Error("PROTOCOL_EXECUTION_NOT_FOUND");
  const summary = requiredText(input.summary, "PROTOCOL_OUTCOME_SUMMARY_REQUIRED");
  const protocolExecutions = state.protocolExecutions.map((item) =>
    item.id === executionId
      ? { ...item, status: "completed" as const, completedAt: now, outcomeSummary: summary }
      : item,
  );
  const existingOutcome = state.protocolOutcomes.find((item) => item.protocolExecutionId === executionId);
  const outcome: ProtocolOutcome = {
    id: existingOutcome?.id ?? `protocol-outcome-${now}`,
    protocolExecutionId: executionId,
    ownerUserId: state.activeUserId,
    result: input.result,
    summary,
    evidenceRecordIds: input.evidenceRecordIds ?? execution.recordIds,
    completedAt: now,
  };
  const protocolOutcomes = existingOutcome
    ? state.protocolOutcomes.map((item) => item.id === existingOutcome.id ? outcome : item)
    : [...state.protocolOutcomes, outcome];
  return nextRevision({ ...state, protocolExecutions, protocolOutcomes });
}
