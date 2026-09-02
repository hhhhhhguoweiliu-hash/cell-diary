export const MAX_IMPORT_BYTES = 80 * 1024 * 1024;
export const MAX_IMPORT_PIXELS = 25 * 1024 * 1024;
export const MAX_PREVIEW_EDGE = 1600;

export function isTiffName(name: string) {
  return /\.(tif|tiff)$/i.test(name || "");
}

export function isCommonImageName(name: string) {
  return /\.(jpe?g|png|gif|webp|bmp|svg|ico|tif|tiff)$/i.test(name || "");
}

export function fitWithin(width: number, height: number, maxEdge = MAX_PREVIEW_EDGE) {
  const edge = Math.max(width, height);
  if (!width || !height || edge <= maxEdge) return { width, height, scale: 1 };
  const scale = maxEdge / edge;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)), scale };
}

export function compressionText(value: number) {
  const names: Record<number,string> = {1:"未压缩",2:"CCITT RLE",3:"CCITT Group 3",4:"CCITT Group 4",5:"LZW",6:"JPEG (old)",7:"JPEG",8:"Deflate",32773:"PackBits",32946:"Deflate"};
  return names[Number(value)] ?? `Compression ${value || "未知"}`;
}
