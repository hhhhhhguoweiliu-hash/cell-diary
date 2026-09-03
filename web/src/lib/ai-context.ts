import type { RepositoryState } from "../domain/models";

export interface AssistantContextSelection {
  cellId?: string;
  helpCaseId?: string;
  protocolId?: string;
}

function line(label: string, value: unknown) {
  if (value === undefined || value === null || value === "") return "";
  return `${label}: ${String(value)}`;
}

export function buildAssistantContext(state: RepositoryState, selection: AssistantContextSelection) {
  const sections: string[] = [];

  if (selection.cellId) {
    const cell = state.cells.find((item) => item.id === selection.cellId);
    if (cell) {
      const records = state.records
        .filter((item) => item.cellId === cell.id)
        .sort((a, b) => b.observedAt - a.observedAt)
        .slice(0, 12);
      sections.push([
        "[CELL]",
        line("名称", cell.displayName),
        line("细胞系", cell.cellLine),
        line("代次", cell.passage),
        line("条件", cell.condition),
        line("培养基", cell.medium),
        line("实验分组", cell.experimentGroup),
        line("最近汇合度", cell.latestConfluence === undefined ? "" : `${cell.latestConfluence}%`),
        "最近记录:",
        ...records.map((record) => [
          `- ${new Date(record.observedAt).toISOString()} · ${record.operation}`,
          line("  汇合度", record.confluence === undefined ? "" : `${record.confluence}%`),
          line("  形态", record.morphology),
          line("  备注", record.note),
          `  图片附件: ${record.mediaAssetIds.length}（图片内容未发送）`,
        ].filter(Boolean).join("\n")),
      ].filter(Boolean).join("\n"));
    }
  }

  if (selection.helpCaseId) {
    const help = state.helpCases.find((item) => item.id === selection.helpCaseId);
    if (help) {
      const responses = state.helpResponses.filter((item) => item.helpCaseId === help.id);
      const outcome = state.helpOutcomes.find((item) => item.helpCaseId === help.id);
      sections.push([
        "[HELP CASE]",
        line("问题", help.question),
        line("上下文", help.contextSummary),
        line("状态", help.status),
        help.appliedAction ? line("实际行动", help.appliedAction.summary) : "",
        "同行回复:",
        ...responses.map((response) => `- ${response.judgment} / confidence ${response.confidence}: ${response.note}；建议：${response.suggestions.join("、")}`),
        outcome ? line("Outcome", `${outcome.result}；${outcome.note}`) : "Outcome: 尚未记录",
      ].filter(Boolean).join("\n"));
    }
  }

  if (selection.protocolId) {
    const protocol = state.protocols.find((item) => item.id === selection.protocolId);
    if (protocol) {
      const version = state.protocolVersions.find((item) => item.id === protocol.currentVersionId);
      const executions = state.protocolExecutions
        .filter((item) => item.protocolId === protocol.id)
        .sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0))
        .slice(0, 6);
      sections.push([
        "[PROTOCOL]",
        line("标题", protocol.title),
        line("细胞系", protocol.cellLine),
        line("摘要", protocol.summary),
        line("状态", protocol.status),
        version ? `当前版本 V${version.version}（${version.changeNote}）` : "当前版本缺失",
        ...(version?.steps ?? []).map((step) => `${step.order}. ${step.title}: ${step.instruction}${step.caution ? `；注意：${step.caution}` : ""}`),
        "最近执行:",
        ...executions.map((execution) => {
          const outcome = state.protocolOutcomes.find((item) => item.protocolExecutionId === execution.id);
          return `- ${execution.status} · Cell ${execution.cellId}${outcome ? ` · Outcome ${outcome.result}: ${outcome.summary}` : " · Outcome 待补"}`;
        }),
      ].filter(Boolean).join("\n"));
    }
  }

  if (!sections.length) {
    sections.push("[NO SELECTED EXPERIMENT CONTEXT]\n用户没有选择 Cell、Help Case 或 Protocol。不要假设任何实验事实。");
  }

  return sections.join("\n\n").slice(0, 18_000);
}
