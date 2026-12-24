import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const send = vi.hoisted(() => vi.fn());
const emailEnv = vi.hoisted(() => vi.fn());
vi.mock("@/lib/domain/email-alerts/service", () => ({ sendDueEmailAlerts: send }));
vi.mock("@/lib/env", () => ({ getServerEnv: () => ({ CRON_SECRET: "cron-secret" }), getEmailEnv: emailEnv }));

import { POST } from "../route";

const call = (secret?: string) =>
  POST(
    new NextRequest("https://garderobe.example/api/cron/email-alerts", {
      method: "POST",
      headers: secret ? { "x-cron-secret": secret } : {}
    })
  );

describe("POST /api/cron/email-alerts", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    emailEnv.mockReturnValue({ apiKey: "key", from: "from" });
  });

  it("refuses a caller without the secret", async () => {
    expect((await call()).status).toBe(401);
    expect(send).not.toHaveBeenCalled();
  });

  it("claims nothing until an email provider is set up", async () => {
    emailEnv.mockReturnValue(null);
    expect(await (await call("cron-secret")).json()).toEqual({ status: "not configured" });
    expect(send).not.toHaveBeenCalled();
  });

  it("sends with links to its own address", async () => {
    send.mockResolvedValue({ sent: 1, retry: 0, failed: 0 });
    expect((await call("cron-secret")).status).toBe(200);
    expect(send).toHaveBeenCalledWith("https://garderobe.example", { apiKey: "key", from: "from" });
  });
});
