import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.hoisted(() => vi.fn());
const logError = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: () => ({ rpc }) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getRequiredUser: vi.fn() }));
vi.mock("@/lib/observability/logger", () => ({ logger: { error: logError } }));

import { sendDueEmailAlerts, turnOffEmailAlerts } from "../service";

const ID = "11111111-1111-4111-8111-111111111111";
const ROW = {
  id: ID,
  email: "seller@example.com",
  thread_id: "22222222-2222-4222-8222-222222222222",
  event: "text",
  offer_cents: null,
  piece_title: "linen shirt",
  is_seller: true
};
const SENDER = { apiKey: "test-key", from: "Garderobe <alerts@garderobe.example>" };
const fetchMock = vi.fn();
const send = () => sendDueEmailAlerts("https://garderobe.example", SENDER, 0);
const outcomes = () => rpc.mock.calls.filter(([name]) => name === "finish_email_alert").map(([, args]) => args);

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  rpc.mockImplementation(async (name: string) => ({ data: name === "claim_email_alerts" ? [ROW] : null, error: null }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("sendDueEmailAlerts", () => {
  it("sends one email, with a key that stops duplicates and a one-click way out", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
    expect(await send()).toEqual({ sent: 1, retry: 0, failed: 0 });

    const [url, init] = fetchMock.mock.calls[0]!;
    const body = JSON.parse(init.body);
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers["Idempotency-Key"]).toBe(`email-alert/${ID}`);
    expect(body.to).toEqual(["seller@example.com"]);
    expect(body.headers["List-Unsubscribe"]).toContain(`/api/email-alerts/off?alert=${ID}`);
    expect(outcomes()).toEqual([{ p_id: ID, p_outcome: "sent" }]);
  });

  it.each([
    [429, "retry"],
    [500, "retry"],
    [401, "retry"],
    [422, "failed"]
  ])("records a %i answer as %s, without logging the address", async (status, outcome) => {
    fetchMock.mockResolvedValue(new Response("seller@example.com is bad", { status }));
    await send();
    expect(outcomes()).toEqual([{ p_id: ID, p_outcome: outcome }]);
    expect(JSON.stringify(logError.mock.calls.map(([name, error, extra]) => [name, String(error), extra]))).not.toContain(
      "seller@example.com"
    );
  });

  it("tries again after a timeout", async () => {
    fetchMock.mockRejectedValue(new DOMException("Timed out", "TimeoutError"));
    expect(await send()).toEqual({ sent: 0, retry: 1, failed: 0 });
  });

  it("carries on with the others when one fails", async () => {
    const second = { ...ROW, id: "33333333-3333-4333-8333-333333333333" };
    rpc.mockImplementation(async (name: string) => ({ data: name === "claim_email_alerts" ? [ROW, second] : null, error: null }));
    fetchMock.mockResolvedValueOnce(new Response("", { status: 500 })).mockResolvedValueOnce(new Response("{}"));
    expect(await send()).toEqual({ sent: 1, retry: 1, failed: 0 });
  });
});

describe("turnOffEmailAlerts", () => {
  it("refuses anything that is not an id without asking the database", async () => {
    expect(await turnOffEmailAlerts("nope")).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("says whether the link was one of ours", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    expect(await turnOffEmailAlerts(ID)).toBe(true);
  });
});
