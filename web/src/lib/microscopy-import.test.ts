import { describe, expect, it } from "vitest";
import { fitWithin, isCommonImageName, isTiffName } from "./microscopy-import";

describe("microscopy import helpers", () => {
  it("recognizes TIFF and common images", () => {
    expect(isTiffName("sample.TIFF")).toBe(true);
    expect(isCommonImageName("cells.webp")).toBe(true);
    expect(isCommonImageName("cells.nd2")).toBe(false);
  });
  it("fits large images without distortion", () => {
    expect(fitWithin(3200,1600,1600)).toEqual({width:1600,height:800,scale:0.5});
  });
});
