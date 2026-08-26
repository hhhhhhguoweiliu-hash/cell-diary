import { describe, expect, it } from "vitest";
import { adaptLegacySnapshot } from "./legacy-pair-adapter";

describe("legacy snapshot adapter", () => {
  it("preserves legacy ids and never promotes OPENID to userId", () => {
    const result = adaptLegacySnapshot(
      { cells: [{ id: "cell-old", name: "ARPE-19", createdAt: 10 }], records: [{ id: "record-old", cellId: "cell-old", createdAt: 20, operation: "传代" }] },
      "user-stable",
    );
    expect(result.cells[0]).toMatchObject({ id: "cell-old", legacyId: "cell-old", ownerUserId: "user-stable", visibility: "private" });
    expect(result.records[0]).toMatchObject({ id: "record-old", legacyId: "record-old", authorUserId: "user-stable", kind: "passage" });
  });
});
