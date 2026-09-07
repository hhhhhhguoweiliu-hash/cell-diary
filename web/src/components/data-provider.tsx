"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { HelpOutcome, HelpResponse, RepositoryState } from "@/domain/models";
import { addHelpResponse, recordHelpAction, resolveHelpCase } from "@/domain/mutations";
import { loadRepository, resetRepository, saveRepository } from "@/domain/repository";
import { createSeedState } from "@/domain/seed";

type RepositorySource = "loading" | "seed" | "storage" | "recovered" | "legacy";

interface DataContextValue {
  state: RepositoryState;
  source: RepositorySource;
  submitResponse(input: Omit<HelpResponse, "id" | "createdAt" | "responderUserId">): void;
  saveAction(helpCaseId: string, summary: string, responseIds: string[]): void;
  saveOutcome(input: Omit<HelpOutcome, "id" | "resolvedAt" | "ownerUserId">): void;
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

  const commit = useCallback((update: (current: RepositoryState) => RepositoryState) => {
    setState((current) => {
      const next = update(current);
      saveRepository(window.localStorage, next);
      return next;
    });
    setSource("storage");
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
