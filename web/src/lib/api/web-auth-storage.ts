export const WEB_SESSION_KEY = "microdiary.web.session.v1";
export const WEB_DEMO_BYPASS_KEY = "microdiary.web.demo_bypass.v1";
export const WEB_DEVICE_KEY = "microdiary.web.device.v1";

export function getOrCreateDeviceId(storage: Storage) {
  const existing = storage.getItem(WEB_DEVICE_KEY);
  if (existing) return existing;
  const random = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  storage.setItem(WEB_DEVICE_KEY, random);
  return random;
}
