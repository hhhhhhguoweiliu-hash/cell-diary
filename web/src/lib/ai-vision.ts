export const MAX_AI_VISION_BYTES = 5 * 1024 * 1024;

export type LocalVisionImage = {
  source: "local";
  name: string;
  dataUrl: string;
  size: number;
};

export type CloudVisionImage = {
  source: "cloud";
  name: string;
  fileID: string;
};

export type VisionImage = LocalVisionImage | CloudVisionImage;

export function parseImageDataUrl(dataUrl: string) {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || "").trim());
  if (!match) throw new Error("AI_IMAGE_FORMAT_UNSUPPORTED");
  const base64 = match[2];
  const bytes = Buffer.from(base64, "base64");
  if (!bytes.length) throw new Error("AI_IMAGE_EMPTY");
  if (bytes.length > MAX_AI_VISION_BYTES) throw new Error("AI_IMAGE_TOO_LARGE");
  return { mime: match[1], base64, bytes, size: bytes.length };
}

export function requireVisionConsent(value: unknown) {
  if (value !== true) throw new Error("AI_IMAGE_CONSENT_REQUIRED");
  return true;
}

export function normalizeVisionImage(value: unknown): VisionImage | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  if (raw.source === "cloud") {
    const fileID = typeof raw.fileID === "string" ? raw.fileID.trim() : "";
    if (!fileID) throw new Error("AI_CLOUD_IMAGE_REQUIRED");
    return { source: "cloud", fileID, name: typeof raw.name === "string" ? raw.name.slice(0, 180) : "云端显微图片" };
  }
  if (raw.source === "local") {
    const dataUrl = typeof raw.dataUrl === "string" ? raw.dataUrl.trim() : "";
    const parsed = parseImageDataUrl(dataUrl);
    return {
      source: "local",
      name: typeof raw.name === "string" ? raw.name.slice(0, 180) : "显微图片",
      dataUrl,
      size: parsed.size,
    };
  }
  throw new Error("AI_IMAGE_SOURCE_UNSUPPORTED");
}
