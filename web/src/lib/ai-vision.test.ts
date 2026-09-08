import { describe, expect, it } from "vitest";
import { MAX_AI_VISION_BYTES, MAX_AI_VISION_IMAGES, normalizeVisionImage, normalizeVisionImages, parseImageDataUrl } from "./ai-vision";

describe("AI vision input", () => {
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

  it("supports a bounded multi-image request", () => {
    const images = normalizeVisionImages([
      { source: "local", name: "a.png", dataUrl: "data:image/png;base64,QUJD" },
      { source: "cloud", name: "b.jpg", fileID: "cloud://env/b.jpg" },
    ]);
    expect(images).toHaveLength(2);
    expect(() => normalizeVisionImages(Array.from({ length: MAX_AI_VISION_IMAGES + 1 }, (_, index) => ({ source: "cloud", name: `${index}.jpg`, fileID: `cloud://env/${index}.jpg` })))).toThrow("AI_IMAGE_COUNT_EXCEEDED");
  });
});
