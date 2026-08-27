"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { HelpOutcome, HelpResponse, RepositoryState } from "@/domain/models";
import { addHelpResponse, recordHelpAction, resolveHelpCase } from "@/domain/mutations";
import { loadRepository, resetRepository, saveRepository } from "@/domain/repository";
import { createSeedState } from "@/domain/seed";
import { adaptLegacySnapshot } from "@/lib/api/legacy-pair-adapter";
import { WebAuthClient } from "@/lib/api/web-auth-client";
import { WEB_SESSION_KEY } from "@/lib/api/web-auth-storage";

type RepositorySource = "loading" | "seed" | "storage" | "recovered" | "live";

interface DataContextValue {
  state: RepositoryState;
  source: RepositorySource;
  authError: string;
  submitResponse(input: Omit<HelpResponse, "id" | "createdAt" | "responderUserId">): void;
  saveAction(helpCaseId: string, summary: string, responseIds: string[]): void;
  saveOutcome(input: Omit<HelpOutcome, "id" | "resolvedAt" | "ownerUserId">): void;
  resetDevelopmentData(): void;
  refreshLiveData(): Promise<void>;
  logoutLive(): Promise<void>;
}

const DataContext = createContext<DataContextValue | null>(null);
const LIVE_USER_ID = "wechat-mini-current-user";

function liveStateFromSnapshot(snapshot: Awaited<ReturnType<WebAuthClient["snapshot"]>>): RepositoryState {
  const adapted = adaptLegacySnapshot(snapshot, LIVE_USER_ID);
  return {
    schemaVersion: 1,
    revision: Date.now(),
    activeUserId: LIVE_USER_ID,
    users: [{ id: LIVE_USER_ID, displayName: "微信小程序用户", avatarInitials: "微", roleLabel: "微信扫码登录" }],
    labs: [],
    labMembers: [],
    mediaAssets: adapted.mediaAssets,
    cells: adapted.cells,
    records: adapted.records,
    helpCases: [],
    helpResponses: [],
    helpOutcomes: [],
    protocols: [],
    protocolVersions: [],
    protocolExecutions: [],
    protocolOutcomes: [],
    shareGrants: [],
  };
}

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<RepositoryState>(() => createSeedState());
  const [source, setSource] = useState<RepositorySource>("loading");
  const [authError, setAuthError] = useState("");

  const loadLive = useCallback(async () => {
    const sessionToken = window.localStorage.getItem(WEB_SESSION_KEY) ?? "";
    if (!sessionToken) return false;
    const client = new WebAuthClient();
    const status = await client.sessionStatus(sessionToken);
    if (!status.linked) {
      window.localStorage.removeItem(WEB_SESSION_KEY);
      return false;
    }
    const snapshot = await client.snapshot(sessionToken);
    setState(liveStateFromSnapshot(snapshot));
    setSource("live");
    setAuthError("");
    return true;
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      const loaded = loadRepository(window.localStorage);
      try {
        const didLoadLive = await loadLive();
        if (!active || didLoadLive) return;
      } catch (error) {
        if (!active) return;
        setAuthError(error instanceof Error ? error.message : "WEB_AUTH_FAILED");
      }
      if (!active) return;
      setState(loaded.state);
      setSource(loaded.source);
    })();
    return () => {
      active = false;
    };
  }, [loadLive]);

  const commit = useCallback((update: (current: RepositoryState) => RepositoryState) => {
    setState((current) => {
      const next = update(current);
      if (source !== "live") saveRepository(window.localStorage, next);
      return next;
    });
    if (source !== "live") setSource("storage");
  }, [source]);

  const value = useMemo<DataContextValue>(
    () => ({
      state,
      source,
      authError,
      submitResponse(input) {
        commit((current) => addHelpResponse(current, input));
      },
      saveAction(helpCaseId, summary, responseIds) {
        commit((current) => recordHelpAction(current, helpCaseId, summary, responseIds));
      },
      saveOutcome(input) {
        commit((current) => resolveHelpCase(current, input));
      },
      resetDevelopmentData() {
        const next = resetRepository(window.localStorage);
        setState(next);
        setSource("seed");
      },
      async refreshLiveData() {
        await loadLive();
      },
      async logoutLive() {
        const token = window.localStorage.getItem(WEB_SESSION_KEY) ?? "";
        if (token) {
          try { await new WebAuthClient().unlink(token); } catch (error) {}
        }
        window.localStorage.removeItem(WEB_SESSION_KEY);
        window.location.reload();
      },
    }),
    [authError, commit, loadLive, source, state],
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
  const context = useContext(DataContext);
  if (!context) throw new Error("useData must be used inside DataProvider");
  return context;
}
