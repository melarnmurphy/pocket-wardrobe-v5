import { authErrorMessage, authNoticeMessage } from "@/lib/domain/auth/messages";
import { safeNextPath } from "@/lib/domain/auth/next-path";

export type AuthSearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Turns the query string of an account page into values that are safe to render. */
export async function readAuthSearchParams(searchParams: AuthSearchParams) {
  const params = await searchParams;
  const one = (name: string) => {
    const value = params[name];
    return typeof value === "string" ? value : undefined;
  };

  return {
    next: safeNextPath(one("next")) ?? "",
    mode: one("mode"),
    error: authErrorMessage(one("error")),
    notice: authNoticeMessage(one("notice"))
  };
}
