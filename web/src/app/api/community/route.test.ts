import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ token: "", call: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => mocks.token ? { value: mocks.token } : undefined }) }));
vi.mock("@/lib/server/web-diary", () => ({ WEB_SESSION_COOKIE: "session", callWebDiary: mocks.call }));
import { POST } from "./route";
const request = (body: unknown, origin = "https://example.test") => new Request("https://example.test/api/community", { method: "POST", headers: { origin }, body: JSON.stringify(body) });
beforeEach(() => { mocks.token = ""; mocks.call.mockReset().mockResolvedValue({ items: [] }); });
describe("community trust boundary", () => {
  it("accepts the browser Host when Next uses an internal URL", async () => {
    const input = new Request("http://localhost:4318/api/community", { method: "POST", headers: { origin: "http://127.0.0.1:4318", host: "127.0.0.1:4318" }, body: JSON.stringify({ action: "list" }) });
    expect((await POST(input)).status).toBe(200);
  });
  it("allows anonymous reads but never trusts body identity or session", async () => {
    expect((await POST(request({ action: "list", sessionToken: "forged", ownerOpenId: "victim" }))).status).toBe(200);
    expect(mocks.call).toHaveBeenCalledWith("communityList", {}, "");
  });
  it("requires a server cookie for mutations and only forwards allowed fields", async () => {
    expect((await POST(request({ action: "publish", sessionToken: "forged" }))).status).toBe(401);
    expect(mocks.call).not.toHaveBeenCalled();
    mocks.token = "trusted-cookie";
    await POST(request({ action: "reply", postId: "post-test", body: "hello", ownerOpenId: "victim", sessionToken: "forged", publishConsent: true, aiGenerated: true }));
    expect(mocks.call).toHaveBeenCalledWith("communityReply", { postId: "post-test", body: "hello", publishConsent: true, aiGenerated: true }, "trusted-cookie");
  });
  it("rejects cross-origin writes, inherited actions and malformed bodies", async () => {
    expect((await POST(request({ action: "publish" }, "https://attacker.test"))).status).toBe(403);
    for (const body of [null, [], { action: "__proto__" }, { action: "constructor" }, { action: "list", body: "x".repeat(16001) }]) expect((await POST(request(body))).status).toBe(400);
    expect(mocks.call).not.toHaveBeenCalled();
  });
  it("does not expose backend diagnostics or cache authenticated responses", async () => {
    mocks.call.mockRejectedValueOnce(new Error("upstream credential=synthetic-secret"));
    const response = await POST(request({ action: "list" }));
    expect(await response.json()).toEqual({ success: false, error: "COMMUNITY_UNAVAILABLE" });
    expect(response.headers.get("cache-control")).toBe("no-store");
    mocks.call.mockRejectedValueOnce(new Error("COMMUNITY_RATE_LIMITED"));
    expect((await POST(request({ action: "list" }))).status).toBe(429);
  });
});
