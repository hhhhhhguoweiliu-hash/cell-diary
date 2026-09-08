import { describe, expect, it } from "vitest";
import { MAX_AI_VISION_BYTES, normalizeVisionImage, parseImageDataUrl, requireVisionConsent } from "./ai-vision";

describe("AI vision authorization", () => {
  it("requires an explicit per-request image consent", () => {
    expect(() => requireVisionConsent(false)).toThrow("AI_IMAGE_CONSENT_REQUIRED");
    expect(() => requireVisionConsent(undefined)).toThrow("AI_IMAGE_CONSENT_REQUIRED");
    expect(requireVisionConsent(true)).toBe(true);
  });

  it("accepts only bounded image data URLs", () => {
    const parsed = parseImageDataUrl("data:image/png;base64,QUJD");
    expect(parsed.mime).toBe("image/png");
    expect(parsed.size).toBe(3);
    expect(() => parseImageDataUrl("data:text/plain;base64,QUJD")).toThrow("AI_IMAGE_FORMAT_UNSUPPORTED");
    const tooLarge = Buffer.alloc(MAX_AI_VISION_BYTES + 1).toString("base64");
    expect(() => parseImageDataUrl(`data:image/jpeg;base64,${tooLarge}`)).toThrow("AI_IMAGE_TOO_LARGE");
  });

  it("distinguishes new local uploads from already-cloud images", () => {
    expect(normalizeVisionImage({ source: "local", name: "a.png", dataUrl: "data:image/png;base64,QUJD" })?.source).toBe("local");
    expect(normalizeVisionImage({ source: "cloud", name: "old.jpg", fileID: "cloud://env/a.jpg" })).toEqual({ source: "cloud", name: "old.jpg", fileID: "cloud://env/a.jpg" });
  });
});
