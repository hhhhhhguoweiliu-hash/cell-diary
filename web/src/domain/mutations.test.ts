import { describe, expect, it } from "vitest";
import { recordHelpAction, resolveHelpCase } from "./mutations";
import { createSeedState } from "./test-fixture";

describe("help loop mutations", () => {
  it("records an action before outcome", () => {
    const next = recordHelpAction(createSeedState(), "help-arpe-rounding", "继续观察", ["response-wang"], 10);
    const item = next.helpCases.find((help) => help.id === "help-arpe-rounding");
    expect(item?.status).toBe("open");
    expect(item?.appliedAction?.adoptedResponseIds).toEqual(["response-wang"]);
  });

  it("creates a separate HelpOutcome and resolves the case", () => {
    const next = resolveHelpCase(
      createSeedState(),
      { helpCaseId: "help-arpe-rounding", result: "improved", adoptedResponseIds: ["response-wang"], actionsActuallyTaken: ["换液"], followUpRecordIds: ["record-arpe-d6"], note: "改善" },
      20,
    );
    expect(next.helpOutcomes.at(-1)?.helpCaseId).toBe("help-arpe-rounding");
    expect(next.helpCases.find((help) => help.id === "help-arpe-rounding")?.status).toBe("resolved");
  });
});
