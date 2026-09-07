import { describe, expect, it } from "vitest";
import { createSeedState } from "../domain/test-fixture";
import { buildAssistantContext } from "./ai-context";

describe("AI assistant context", () => {
  it("includes selected structured experiment context", () => {
    const state = createSeedState();
    const text = buildAssistantContext(state, { cellId: "cell-arpe19", helpCaseId: "help-arpe-rounding", protocolId: "protocol-arpe-maintenance" });
    expect(text).toContain("[CELL]");
    expect(text).toContain("测试样本");
    expect(text).toContain("[HELP CASE]");
    expect(text).toContain("[PROTOCOL]");
  });

  it("does not send stored microscope image URLs", () => {
    const state = createSeedState();
    const text = buildAssistantContext(state, { cellId: "cell-arpe19" });
    for (const asset of state.mediaAssets) expect(text).not.toContain(asset.url);
    expect(text).toContain("图片内容未发送");
  });

  it("does not invent context when nothing is selected", () => {
    const text = buildAssistantContext(createSeedState(), {});
    expect(text).toContain("NO SELECTED EXPERIMENT CONTEXT");
  });
});
