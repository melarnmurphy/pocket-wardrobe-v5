import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
const logError = vi.fn();
const fetchMock = vi.fn();
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: () => ({ rpc }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/observability/logger", () => ({ logger: { error: logError } }));
vi.mock("@/lib/env", () => ({ getBackendEnv: () => ({ BACKEND_URL: "http://backend.test" }) }));

const { POST } = await import("@/app/api/webhooks/stripe/identity/route");

const RAW = '{ "id": "evt_1",  "name": "Wilhelmina \\u00e9 é" }\n';
const DECISION = {
  user_id: "11111111-1111-4111-8111-111111111111",
  reference: "vs_1",
  mode: "test",
  status: "failed",
  failure_reason: "under_18"
};
const steps: string[] = [];

function deliver(body: string = RAW, headers: Record<string, string> = { "stripe-signature": "t=1,v1=a" }) {
  return POST(
    new NextRequest("https://garderobe.test/api/webhooks/stripe/identity", { method: "POST", headers, body })
  );
}

function answer({ decision = DECISION as unknown, redact = 204, decide = 200 } = {}) {
  fetchMock.mockImplementation(async (url: URL) => {
    const isRedact = url.pathname.endsWith("/redact");
    steps.push(isRedact ? "redact" : "decide");
    const status = isRedact ? redact : decide;
    if (status === 204) return new Response(null, { status });
    if (status === 200) return Response.json({ decision });
    const code = status === 401 ? "unauthenticated" : "unavailable";
    return Response.json({ error: { code, message: "Refused." } }, { status });
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", fetchMock);
  steps.length = 0;
  answer();
  rpc.mockImplementation(async () => {
    steps.push("store");
    return { data: true, error: null };
  });
});

describe("POST /api/webhooks/stripe/identity", () => {
  it("decides, stores and then redacts, with the same signed bytes each time", async () => {
    const response = await deliver();
    expect(response.status).toBe(200);
    expect(steps).toEqual(["decide", "store", "redact"]);
    expect(rpc).toHaveBeenCalledWith("record_identity_check", {
      p_user_id: DECISION.user_id,
      p_reference: "vs_1",
      p_mode: "test",
      p_status: "failed",
      p_failure_reason: "under_18"
    });
    for (const [url, init] of fetchMock.mock.calls) {
      expect(url.href).toMatch(/^http:\/\/backend\.test\/v1\/identity\/events/);
      expect(new TextDecoder().decode(init.body)).toBe(RAW);
      expect(init.headers["Stripe-Signature"]).toBe("t=1,v1=a");
      expect(init.headers).not.toHaveProperty("Authorization");
    }
  });

  it("still redacts when there was nothing to update", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    expect((await deliver()).status).toBe(200);
    expect(steps).toEqual(["decide", "redact"]);
  });

  it("does nothing more when the message needs no action", async () => {
    answer({ decision: null });
    expect((await deliver()).status).toBe(200);
    expect(steps).toEqual(["decide"]);
  });

  it("does not redact when the outcome was not stored", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "57014", message: "vs_1 timed out" } });
    expect((await deliver()).status).toBe(500);
    expect(steps).toEqual(["decide"]);
    expect(String(logError.mock.calls[0]?.[1])).not.toContain("vs_1");
  });

  it.each([{ decide: 503 }, { redact: 503 }, { decision: { ...DECISION, status: "pending" } }])(
    "asks for another delivery after %o",
    async (failure) => {
      answer(failure);
      const response = await deliver();
      expect(response.status).toBe(500);
      expect(await response.text()).not.toContain("Wilhelmina");
      expect(JSON.stringify(logError.mock.calls)).not.toContain("Wilhelmina");
    }
  );

  it("refuses an unsigned, badly signed or oversized message", async () => {
    expect((await deliver(RAW, {})).status).toBe(400);
    const signature = { "stripe-signature": "t=1,v1=a" };
    expect((await deliver(RAW, { ...signature, "content-length": "70000" })).status).toBe(413);
    expect((await deliver("x".repeat(65_537))).status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
    answer({ decide: 401 });
    expect((await deliver()).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });
});
