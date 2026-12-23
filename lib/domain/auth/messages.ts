/**
 * Messages that arrive through the URL are looked up by code. The text of a
 * query parameter is never shown, because anyone can write a link that puts
 * their own words on the sign-in page.
 */
const ERROR_MESSAGES = {
  link_expired: "That link has expired or was already used. Request a new one to continue.",
  link_other_browser:
    "We could not finish signing you in from that link. Open the link in the browser you requested it from, or request a new one.",
  session_missing: "Your password link has expired. Request a new one to continue."
} as const;

const NOTICE_MESSAGES = {
  email_confirmed: "Your email is confirmed. Sign in to continue."
} as const;

export type AuthErrorCode = keyof typeof ERROR_MESSAGES;
export type AuthNoticeCode = keyof typeof NOTICE_MESSAGES;

export function authErrorMessage(code: string | undefined): string | undefined {
  if (!code) return undefined;
  return Object.hasOwn(ERROR_MESSAGES, code)
    ? ERROR_MESSAGES[code as AuthErrorCode]
    : "Something went wrong. Please try again.";
}

export function authNoticeMessage(code: string | undefined): string | undefined {
  return code && Object.hasOwn(NOTICE_MESSAGES, code) ? NOTICE_MESSAGES[code as AuthNoticeCode] : undefined;
}

/** Builds a link to an account page, leaving out anything empty. */
export function authPageHref(
  page: "/sign-in" | "/sign-up",
  params: { mode?: "reset"; next?: string | null; error?: AuthErrorCode; notice?: AuthNoticeCode }
): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) query.set(key, value);
  }
  return query.size ? `${page}?${query}` : page;
}
