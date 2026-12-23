import { describe, expect, it } from "vitest";
import { isAuthorisedCronRequest } from "@/lib/security/cron-auth";

function request(headers: Record<string, string> = {}) {
  return new Request("https://garderobe.test/api/cron/any", { headers });
}

describe("isAuthorisedCronRequest", () => {
  it("accepts either header", () => {
    expect(isAuthorisedCronRequest(request({ authorization: "Bearer secret" }), "secret")).toBe(true);
    expect(isAuthorisedCronRequest(request({ "x-cron-secret": "secret" }), "secret")).toBe(true);
    expect(
      isAuthorisedCronRequest(request({ authorization: "Bearer wrong", "x-cron-secret": "secret" }), "secret")
    ).toBe(true);
  });

  it.each<Record<string, string>>([
    {},
    { authorization: "secret" },
    { authorization: "bearer secret" },
    { authorization: "Bearer secrets" },
    { "x-cron-secret": "Bearer secret" }
  ])("refuses %o", (headers) => {
    expect(isAuthorisedCronRequest(request(headers), "secret")).toBe(false);
  });

  it("refuses everything when no secret is configured", () => {
    for (const secret of [undefined, ""]) {
      expect(isAuthorisedCronRequest(request(), secret)).toBe(false);
      expect(isAuthorisedCronRequest(request({ authorization: "Bearer undefined" }), secret)).toBe(false);
      expect(isAuthorisedCronRequest(request({ authorization: "Bearer " }), secret)).toBe(false);
    }
  });
});
