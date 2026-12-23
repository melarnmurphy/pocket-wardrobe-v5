import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { getPublicEnv } from "@/lib/env";
import { completeSignIn } from "@/lib/domain/auth/destination";
import { authPageHref, type AuthErrorCode } from "@/lib/domain/auth/messages";
import { safeNextPath } from "@/lib/domain/auth/next-path";
import type { Database } from "@/types/database";

type CookieWrite = {
  name: string;
  value: string;
  options?: Parameters<NextResponse["cookies"]["set"]>[2];
};

/** The page to return to when an emailed link did not work. */
function failedLinkHref(next: string | null, isSignup: boolean, error: AuthErrorCode) {
  if (next?.startsWith("/auth/set-password")) {
    const inner = new URL(next, "http://garderobe.invalid").searchParams.get("next");
    return authPageHref("/sign-in", { mode: "reset", next: safeNextPath(inner), error });
  }
  return authPageHref(isSignup ? "/sign-up" : "/sign-in", { next, error });
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const isSignup = searchParams.get("flow") === "signup";
  const next = safeNextPath(searchParams.get("next"));
  const redirectTo = (path: string) => NextResponse.redirect(new URL(path, origin));

  if (!code || searchParams.has("error") || searchParams.has("error_description")) {
    return redirectTo(failedLinkHref(next, isSignup, "link_expired"));
  }

  const cookieWrites: CookieWrite[] = [];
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

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user) {
    // Supabase confirms the address before it issues a code, so a sign-up link
    // opened in another browser has still done its job.
    return redirectTo(
      isSignup
        ? authPageHref("/sign-in", { next, notice: "email_confirmed" })
        : failedLinkHref(next, false, "link_other_browser")
    );
  }

  const response = redirectTo(await completeSignIn(supabase, data.user, next));
  for (const { name, value, options } of cookieWrites) response.cookies.set(name, value, options);
  return response;
}
