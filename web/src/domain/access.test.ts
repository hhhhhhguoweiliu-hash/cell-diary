import { describe, expect, it } from "vitest";
import { canReadDiary } from "./access";
import { createSeedState } from "./test-fixture";

describe("diary share grant", () => {
  it("does not treat a private diary as public", () => {
    expect(canReadDiary(createSeedState(), "diary-arpe19", "", Date.UTC(2026, 7, 26)).allowed).toBe(false);
  });

  it("allows the matching, unexpired development share grant", () => {
    const result = canReadDiary(createSeedState(), "diary-arpe19", "demo-arpe-share", Date.UTC(2026, 7, 26));
    expect(result).toEqual({ allowed: true, reason: "share-grant" });
  });
});
