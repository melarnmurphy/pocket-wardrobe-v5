import { describe, expect, it } from "vitest";
import { requestedDestination, safeNextPath } from "@/lib/domain/auth/next-path";

describe("safeNextPath", () => {
  it.each([
    ["/outfits", "/outfits"],
    ["/local/123?tab=offers#latest", "/local/123?tab=offers#latest"],
    ["/auth/set-password?next=%2Foutfits", "/auth/set-password?next=%2Foutfits"]
  ])("keeps the same-site path %s", (raw, expected) => {
    expect(safeNextPath(raw)).toBe(expected);
  });

  it.each([
    "//evil.com",
    "/\\evil.com",
    "\\\\evil.com",
    "/\t/evil.com",
    "/\n/evil.com",
    "/.//evil.com",
    "/x/..//evil.com",
    "https://evil.com",
    "javascript:alert(1)",
    "evil.com",
    "",
    `/${"a".repeat(3000)}`
  ])("rejects %j", (raw) => {
    expect(safeNextPath(raw)).toBeNull();
  });

  it("rejects values that are not a single string", () => {
    expect(safeNextPath(undefined)).toBeNull();
    expect(safeNextPath(null)).toBeNull();
    expect(safeNextPath(["/outfits", "/today"])).toBeNull();
  });
});

describe("requestedDestination", () => {
  it("treats the general entry points as no particular request", () => {
    for (const path of ["/", "/wardrobe", "/onboarding"]) {
      expect(requestedDestination(path)).toBeNull();
    }
  });

  it("never sends a signed-in person back to an account access page or an API route", () => {
    for (const path of ["/sign-in", "/sign-up?next=%2F", "/auth/callback?code=1", "/auth/check-email", "/api/billing/sync"]) {
      expect(requestedDestination(path)).toBeNull();
    }
  });

  it("allows the password page, which a reset link has to reach", () => {
    expect(requestedDestination("/auth/set-password?next=%2Foutfits")).toBe("/auth/set-password?next=%2Foutfits");
  });

  it("keeps a wardrobe link that asks for something specific", () => {
    expect(requestedDestination("/wardrobe?create=1")).toBe("/wardrobe?create=1");
  });
});
