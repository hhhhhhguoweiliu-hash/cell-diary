import { describe, expect, it, vi } from "vitest";
import { ActionEnvelopeClient } from "./action-client";

describe("action envelope client", () => {
  it("posts a single action envelope instead of inventing REST routes", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ success: true, result: { cells: [] } }), { status: 200 }));
    const client = new ActionEnvelopeClient("https://api.example.test/v1", fetcher as typeof fetch);
    await client.call("cells.list", { cursor: null });
    expect(fetcher).toHaveBeenCalledWith("https://api.example.test/v1", expect.objectContaining({ method: "POST", body: JSON.stringify({ action: "cells.list", input: { cursor: null } }) }));
  });
});
