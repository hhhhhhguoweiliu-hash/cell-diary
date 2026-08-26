import type { HelpOutcome, HelpResponse, RepositoryState } from "./models";

function nextRevision(state: RepositoryState): RepositoryState {
  return { ...state, revision: state.revision + 1 };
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
