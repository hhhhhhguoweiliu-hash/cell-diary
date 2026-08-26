export const liveActions = {
  dashboard: "dashboard",
  cellsList: "cells.list",
  cellGet: "cells.get",
  diaryGet: "diary.get",
  helpList: "help.list",
  helpGet: "help.get",
  helpRespond: "help.respond",
  helpSubmitOutcome: "help.outcome.submit",
  labsList: "labs.list",
  labsGet: "labs.get",
  protocolsList: "protocol.list",
  protocolGet: "protocol.get",
  protocolCreate: "protocol.create",
  protocolVersionCreate: "protocol.version.create",
  executionList: "execution.list",
  executionGet: "execution.get",
  executionCreate: "execution.create",
  executionUpdate: "execution.update",
  outcomeList: "outcome.list",
  outcomeGet: "outcome.get",
  outcomeCreate: "outcome.create",
  outcomeUpdate: "outcome.update",
} as const;

interface ActionRequest<TInput> {
  action: string;
  input: TInput;
}

interface ActionResponse<TResult> {
  success: boolean;
  result?: TResult;
  error?: { code: string; message?: string } | string;
  requestId?: string;
}

export class ActionApiError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
    public readonly requestId?: string,
  ) {
    super(code);
    this.name = "ActionApiError";
  }
}

export class ActionEnvelopeClient {
  constructor(
    private readonly endpoint: string,
    private readonly fetcher: typeof fetch = fetch,
  ) {
    if (!endpoint) throw new Error("ACTION_API_ENDPOINT_REQUIRED");
  }

  async call<TResult, TInput extends Record<string, unknown> = Record<string, never>>(
    action: string,
    input: TInput,
    sessionToken?: string,
  ): Promise<TResult> {
    const envelope: ActionRequest<TInput> = { action, input };
    const response = await this.fetcher(this.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
      },
      cache: "no-store",
      body: JSON.stringify(envelope),
    });
    const payload = (await response.json()) as ActionResponse<TResult>;
    if (!response.ok || !payload.success || payload.result === undefined) {
      const code = typeof payload.error === "string" ? payload.error : payload.error?.code;
      throw new ActionApiError(code ?? `HTTP_${response.status}`, response.status, payload.requestId);
    }
    return payload.result;
  }
}
