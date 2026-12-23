import { createServerClient } from "@supabase/ssr";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { resolveDestination } from "@/lib/domain/auth/destination";
import { getPublicEnv } from "@/lib/env";
import { logger } from "@/lib/observability/logger";
import type { Database } from "@/types/database";

type CookieWrite = {
  name: string;
  value: string;
  options?: Parameters<NextResponse["cookies"]["set"]>[2];
};

/**
 * API routes, webhooks and cron routes authenticate themselves. The callback
 * exchanges its own code, and clearing a stale session there would also delete
 * the verifier cookie that the exchange needs.
 */
function managesItsOwnSession(pathname: string) {
  return pathname.startsWith("/api/") || pathname === "/auth/callback";
}

function hasSessionCookie(request: NextRequest) {
  return request.cookies.getAll().some(({ name }) => /^sb-.+-auth-token(\.\d+)?$/.test(name));
}

function isAccessPageVisit(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;
  if (request.method !== "GET" && request.method !== "HEAD") return false;
  if (searchParams.get("mode") === "reset") return false;
  return pathname === "/sign-in" || pathname === "/sign-up";
}

/**
 * Server Components cannot write cookies, so an expired session has to be
 * refreshed here, before the page renders. getClaims refreshes the token and
 * verifies its signature. Pages still make their own authorisation checks.
 */
async function refreshSession(request: NextRequest): Promise<NextResponse> {
  const cookieWrites: CookieWrite[] = [];
  let redirectPath: string | null = null;

  try {
    const env = getPublicEnv();
    const supabase = createServerClient<Database>(
      env.NEXT_PUBLIC_SUPABASE_URL,
      env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      {
        cookies: {
          getAll: () => request.cookies.getAll(),
          setAll(values: CookieWrite[]) {
            for (const write of values) {
              request.cookies.set(write.name, write.value);
              cookieWrites.push(write);
            }
          }
        }
      }
    );
    const { data, error } = await supabase.auth.getClaims();
    const userId = error ? undefined : data?.claims?.sub;
    if (userId && isAccessPageVisit(request)) {
      redirectPath = await resolveDestination(supabase, userId, request.nextUrl.searchParams.get("next"));
    }
  } catch (error) {
    logger.error("session_refresh_failed", error);
  }

  const response = redirectPath
    ? NextResponse.redirect(new URL(redirectPath, request.url))
    : NextResponse.next({ request: { headers: request.headers } });

  for (const { name, value, options } of cookieWrites) response.cookies.set(name, value, options);
  // A response that carries a session must never be stored by a shared cache.
  if (cookieWrites.length) response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const response =
    managesItsOwnSession(pathname) || !hasSessionCookie(request)
      ? NextResponse.next()
      : await refreshSession(request);

  response.headers.set("x-pathname", pathname);
  response.headers.set("x-request-id", request.headers.get("x-request-id") ?? crypto.randomUUID());
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:avif|css|gif|ico|jpe?g|js|map|mp4|otf|png|svg|ttf|txt|webm|webmanifest|webp|woff2?|xml)$).*)"
  ]
};
