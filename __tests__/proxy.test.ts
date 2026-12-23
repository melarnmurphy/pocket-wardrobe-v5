import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { getRedirectUrl, unstable_doesMiddlewareMatch } from "next/experimental/testing/server";

type CookieWrite = { name: string; value: string; options?: object };

const { getClaims, createServerClient, resolveDestination, refreshed } = vi.hoisted(() => ({
  getClaims: vi.fn(),
  createServerClient: vi.fn(),
  resolveDestination: vi.fn(),
  refreshed: { cookies: [] as Array<{ name: string; value: string; options?: object }> }
}));

vi.mock("@/lib/env", () => ({
  getPublicEnv: () => ({
    NEXT_PUBLIC_SUPABASE_URL: "http://supabase.invalid",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon"
  })
}));
vi.mock("@supabase/ssr", () => ({ createServerClient }));
vi.mock("@/lib/domain/auth/destination", () => ({ resolveDestination }));

import { config, proxy } from "@/proxy";

function request(path: string, init: { method?: string; signedIn?: boolean } = {}) {
  return new NextRequest(`https://app.test${path}`, {
    method: init.method ?? "GET",
    headers: init.signedIn === false ? {} : { cookie: "sb-ref-auth-token=old" }
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  refreshed.cookies = [];
  getClaims.mockResolvedValue({ data: { claims: { sub: "u1" } }, error: null });
  resolveDestination.mockResolvedValue("/wardrobe");
  createServerClient.mockImplementation(
    (_url: string, _key: string, options: { cookies: { setAll: (values: CookieWrite[]) => void } }) => ({
      auth: {
        getClaims: async () => {
          if (refreshed.cookies.length) options.cookies.setAll(refreshed.cookies);
          return getClaims();
        }
      }
    })
  );
});

describe("proxy matcher", () => {
  const matches = (url: string) => unstable_doesMiddlewareMatch({ config, nextConfig: {}, url });

  it.each(["/", "/wardrobe", "/local/threads/1", "/sign-in", "/auth/callback", "/api/cron/price-check"])(
    "runs on %s",
    (url) => expect(matches(url)).toBe(true)
  );

  it.each([
    "/_next/static/chunks/app.js",
    "/_next/image",
    "/favicon.ico",
    "/marketing/cover-green-blazer.webp",
    "/robots.txt",
    "/fonts/karla.woff2"
  ])("skips the static asset %s", (url) => expect(matches(url)).toBe(false));
});

describe("proxy", () => {
  it.each([
    "/api/billing/webhook",
    "/api/cron/price-check",
    "/api/pipeline/batch",
    "/auth/callback?code=1"
  ])("leaves %s alone", async (path) => {
    const response = await proxy(request(path));
    expect(createServerClient).not.toHaveBeenCalled();
    expect(response.headers.get("x-request-id")).toBeTruthy();
    expect(getRedirectUrl(response)).toBeNull();
  });

  it("does no session work for a visitor without a session cookie", async () => {
    await proxy(request("/wardrobe", { signedIn: false }));
    expect(createServerClient).not.toHaveBeenCalled();
  });

  it("passes a refreshed session to the page and to the browser", async () => {
    refreshed.cookies = [{ name: "sb-ref-auth-token", value: "new", options: { path: "/" } }];
    const response = await proxy(request("/wardrobe"));
    expect(response.cookies.get("sb-ref-auth-token")?.value).toBe("new");
    expect(response.headers.get("x-middleware-request-cookie")).toContain("sb-ref-auth-token=new");
    expect(response.headers.get("cache-control")).toContain("no-store");
  });

  it("sends a signed-in visitor away from sign-in and keeps the refreshed cookie", async () => {
    refreshed.cookies = [{ name: "sb-ref-auth-token", value: "new", options: { path: "/" } }];
    resolveDestination.mockResolvedValue("/outfits");
    const response = await proxy(request("/sign-in?next=%2Foutfits"));
    expect(resolveDestination).toHaveBeenCalledWith(expect.anything(), "u1", "/outfits");
    expect(getRedirectUrl(response)).toBe("https://app.test/outfits");
    expect(response.cookies.get("sb-ref-auth-token")?.value).toBe("new");
  });

  it("sends a signed-in visitor away from sign-up", async () => {
    expect(getRedirectUrl(await proxy(request("/sign-up")))).toBe("https://app.test/wardrobe");
  });

  it("keeps reset mode open to a signed-in visitor", async () => {
    expect(getRedirectUrl(await proxy(request("/sign-in?mode=reset")))).toBeNull();
  });

  it("never redirects a form submission", async () => {
    expect(getRedirectUrl(await proxy(request("/sign-in", { method: "POST" })))).toBeNull();
  });

  it("shows sign-in when the session cannot be verified", async () => {
    getClaims.mockResolvedValue({ data: null, error: { message: "expired" } });
    expect(getRedirectUrl(await proxy(request("/sign-in")))).toBeNull();
  });

  it("still serves the page when the auth service is unreachable", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    getClaims.mockRejectedValue(new Error("offline"));
    const response = await proxy(request("/wardrobe"));
    expect(response.status).toBe(200);
  });
});
