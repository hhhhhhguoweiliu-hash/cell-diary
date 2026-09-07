"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { HelpOutcome, HelpResponse, RepositoryState } from "@/domain/models";
import {
  addCommunityComment,
  addHelpResponse,
  addProtocolVersion,
  completeProtocolExecution,
  createCommunityPost,
  createProtocol,
  forkProtocol,
  recordHelpAction,
  resolveHelpCase,
  startProtocolExecution,
} from "@/domain/mutations";
import { loadRepository, resetRepository, saveRepository } from "@/domain/repository";
import { createSeedState } from "@/domain/seed";
import { mergeCloudTextSnapshot, type CloudTextSnapshot } from "@/lib/cross-client-sync";

type RepositorySource = "loading" | "seed" | "storage" | "recovered" | "legacy" | "cloud";
type CommunityPostInput = Parameters<typeof createCommunityPost>[1];
type ProtocolCreateInput = Parameters<typeof createProtocol>[1];
type ProtocolVersionInput = Parameters<typeof addProtocolVersion>[2];
type ProtocolOutcomeInput = Parameters<typeof completeProtocolExecution>[2];

interface DataContextValue {
  state: RepositoryState;
  source: RepositorySource;
  submitResponse(input: Omit<HelpResponse, "id" | "createdAt" | "responderUserId">): void;
  saveAction(helpCaseId: string, summary: string, responseIds: string[]): void;
  saveOutcome(input: Omit<HelpOutcome, "id" | "resolvedAt" | "ownerUserId">): void;
  publishCommunityPost(input: CommunityPostInput): void;
  commentCommunityPost(postId: string, body: string): void;
  createProtocolDraft(input: ProtocolCreateInput): void;
  createProtocolVersion(protocolId: string, input: ProtocolVersionInput): void;
  forkProtocolDraft(protocolId: string): void;
  startProtocolRun(protocolId: string, cellId: string): void;
  finishProtocolRun(executionId: string, input: ProtocolOutcomeInput): void;
  mergeCloudText(snapshot: CloudTextSnapshot): void;
  resetDevelopmentData(): void;
}

const DataContext = createContext<DataContextValue | null>(null);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<RepositoryState>(() => createSeedState());
  const [source, setSource] = useState<RepositorySource>("loading");

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const loaded = loadRepository(window.localStorage);
      setState(loaded.state);
      setSource(loaded.source);
    });
    return () => {
      active = false;
    };
  }, []);

  const commit = useCallback((update: (current: RepositoryState) => RepositoryState, nextSource: RepositorySource = "storage") => {
    setState((current) => {
      const next = update(current);
      saveRepository(window.localStorage, next);
      return next;
    });
    setSource(nextSource);
  }, []);

  const value = useMemo<DataContextValue>(
    () => ({
      state,
      source,
      submitResponse(input) {
        commit((current) => addHelpResponse(current, input));
      },
      saveAction(helpCaseId, summary, responseIds) {
        commit((current) => recordHelpAction(current, helpCaseId, summary, responseIds));
      },
      saveOutcome(input) {
        commit((current) => resolveHelpCase(current, input));
      },
      publishCommunityPost(input) {
        commit((current) => createCommunityPost(current, input));
      },
      commentCommunityPost(postId, body) {
        commit((current) => addCommunityComment(current, postId, body));
      },
      createProtocolDraft(input) {
        commit((current) => createProtocol(current, input));
      },
      createProtocolVersion(protocolId, input) {
        commit((current) => addProtocolVersion(current, protocolId, input));
      },
      forkProtocolDraft(protocolId) {
        commit((current) => forkProtocol(current, protocolId));
      },
      startProtocolRun(protocolId, cellId) {
        commit((current) => startProtocolExecution(current, protocolId, cellId));
      },
      finishProtocolRun(executionId, input) {
        commit((current) => completeProtocolExecution(current, executionId, input));
      },
      mergeCloudText(snapshot) {
        commit((current) => mergeCloudTextSnapshot(current, snapshot), "cloud");
      },
      resetDevelopmentData() {
        const next = resetRepository(window.localStorage);
        setState(next);
        setSource("seed");
      },
    }),
    [commit, source, state],
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
  const context = useContext(DataContext);
  if (!context) throw new Error("useData must be used inside DataProvider");
  return context;
}
