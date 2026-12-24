import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const turnOff = vi.hoisted(() => vi.fn());
vi.mock("@/lib/domain/email-alerts/service", () => ({ turnOffEmailAlerts: turnOff }));
vi.mock("@/lib/observability/logger", () => ({ logger: { error: vi.fn() } }));

import * as route from "../route";

const call = (body?: string) =>
  route.POST(
    new NextRequest("https://garderobe.example/api/email-alerts/off?alert=abc", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body
    })
  );

describe("/api/email-alerts/off", () => {
  beforeEach(() => vi.resetAllMocks());

  it("has no GET, so a mail scanner that opens links changes nothing", () => {
    expect("GET" in route).toBe(false);
  });

  it("sends a person to a page that confirms it", async () => {
    turnOff.mockResolvedValue(true);
    const response = await call();
    expect(turnOff).toHaveBeenCalledWith("abc");
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("https://garderobe.example/email-alerts/off?done=yes");
  });

  it("answers a mail app plainly", async () => {
    turnOff.mockResolvedValue(true);
    expect((await call("List-Unsubscribe=One-Click")).status).toBe(200);
  });

  it("keeps the link so that a person can try again after a failure", async () => {
    turnOff.mockRejectedValue(new Error("down"));
    expect((await call()).headers.get("location")).toContain("alert=abc&done=error");
    expect((await call("List-Unsubscribe=One-Click")).status).toBe(500);
  });
});
