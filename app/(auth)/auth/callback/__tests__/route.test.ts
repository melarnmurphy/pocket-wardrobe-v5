import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { exchangeCodeForSession, completeSignIn } = vi.hoisted(() => ({
  exchangeCodeForSession: vi.fn(),
  completeSignIn: vi.fn()
}));

vi.mock("@/lib/env", () => ({
  getPublicEnv: () => ({
    NEXT_PUBLIC_SUPABASE_URL: "http://supabase.invalid",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon"
  })
}));
vi.mock("@supabase/ssr", () => ({
  createServerClient: (
    _url: string,
    _key: string,
    options: { cookies: { setAll: (values: Array<{ name: string; value: string; options: object }>) => void } }
  ) => ({
    auth: {
      exchangeCodeForSession: async (code: string) => {
        options.cookies.setAll([{ name: "sb-test-auth-token", value: "session", options: { path: "/" } }]);
        return exchangeCodeForSession(code);
      }
    }
  })
}));
vi.mock("@/lib/domain/auth/destination", () => ({ completeSignIn }));

import { GET } from "../route";

async function visit(query: string) {
  const response = await GET(new NextRequest(`https://app.test/auth/callback${query}`));
  return { response, location: new URL(response.headers.get("location")!) };
}

describe("auth callback", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    exchangeCodeForSession.mockResolvedValue({ data: { user: { id: "u1" }, session: {} }, error: null });
    completeSignIn.mockResolvedValue("/outfits");
  });

  it("sends the person straight to the decided destination with their session cookie", async () => {
    const { response, location } = await visit("?code=abc&next=%2Foutfits");
    expect(location.href).toBe("https://app.test/outfits");
    expect(completeSignIn).toHaveBeenCalledWith(expect.anything(), { id: "u1" }, "/outfits");
    expect(response.cookies.get("sb-test-auth-token")?.value).toBe("session");
  });

  it("never redirects to another site", async () => {
    completeSignIn.mockResolvedValue("/wardrobe");
    const { location } = await visit("?code=abc&next=%2F%2Fevil.com");
    expect(location.href).toBe("https://app.test/wardrobe");
    const failed = await visit("?error=access_denied&next=%2F%5Cevil.com");
    expect(failed.location.origin).toBe("https://app.test");
    expect(failed.location.searchParams.get("next")).toBeNull();
  });

  it("explains a failed link without repeating text from the URL", async () => {
    const { location } = await visit("?error=access_denied&error_description=Call+1300+000+000&next=%2Foutfits");
    expect(location.pathname).toBe("/sign-in");
    expect(location.searchParams.get("error")).toBe("link_expired");
    expect(location.searchParams.get("next")).toBe("/outfits");
    expect(location.href).not.toContain("1300");
  });

  it("returns a failed reset link to reset mode with the original destination", async () => {
    const { location } = await visit(
      `?error=access_denied&next=${encodeURIComponent("/auth/set-password?next=%2Foutfits")}`
    );
    expect(location.pathname).toBe("/sign-in");
    expect(location.searchParams.get("mode")).toBe("reset");
    expect(location.searchParams.get("next")).toBe("/outfits");
  });

  it("asks someone to sign in when the confirmation link opened in another browser", async () => {
    exchangeCodeForSession.mockResolvedValue({ data: { user: null, session: null }, error: { message: "verifier" } });
    const { location } = await visit("?flow=signup&code=abc");
    expect(location.pathname).toBe("/sign-in");
    expect(location.searchParams.get("notice")).toBe("email_confirmed");
    expect(completeSignIn).not.toHaveBeenCalled();
  });

  it("does not open a page when the link has no code", async () => {
    const { location } = await visit("?next=%2Foutfits");
    expect(location.pathname).toBe("/sign-in");
    expect(exchangeCodeForSession).not.toHaveBeenCalled();
  });
});
