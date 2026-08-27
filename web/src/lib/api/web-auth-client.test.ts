import { describe, expect, it, vi } from "vitest";
import { WebAuthClient } from "./web-auth-client";

describe("WebAuthClient", () => {
  it("creates a scan login challenge without a connection code", async () => {
    const fetcher = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      expect(body.action).toBe("create");
      expect(body.deviceId).toBe("device-1");
      return new Response(JSON.stringify({ success: true, result: {
        challengeId: "challenge-1",
        sessionToken: "session-token-that-is-long-enough",
        qrCodeUrl: "https://example.com/mini.jpg",
        expiresAt: 123,
      } }), { status: 200, headers: { "Content-Type": "application/json" } });
    });
    const client = new WebAuthClient("https://gateway.example/webAuth", fetcher as typeof fetch);
    const result = await client.create("device-1", "Chrome · Windows", "显微日记网页版");
    expect(result.challengeId).toBe("challenge-1");
    expect(result.qrCodeUrl).toContain("mini.jpg");
  });

  it("polls with the browser-only session token", async () => {
    const fetcher = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body));
      expect(body).toMatchObject({ action: "poll", challengeId: "challenge-1", sessionToken: "browser-secret" });
      return new Response(JSON.stringify({ success: true, result: { status: "confirmed", linked: true, expiresAt: 456 } }), { status: 200, headers: { "Content-Type": "application/json" } });
    });
    const client = new WebAuthClient("https://gateway.example/webAuth", fetcher as typeof fetch);
    await expect(client.poll("challenge-1", "browser-secret")).resolves.toMatchObject({ linked: true });
  });
});
