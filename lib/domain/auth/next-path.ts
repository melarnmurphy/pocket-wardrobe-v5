const PROBE_ORIGIN = "http://garderobe.invalid";
const MAX_PATH_LENGTH = 2048;

/** General entry points, which say nothing about where the person wants to go. */
const GENERAL_ENTRY_POINTS = new Set(["/", "/wardrobe", "/onboarding"]);

/**
 * Returns a same-site path, or null when the value could leave the site.
 *
 * Browsers read "//evil.com" and "/\evil.com" as another host, and they strip
 * tabs and newlines before parsing, so a check for a leading slash is not
 * enough. The value is parsed as a browser would parse it, then checked again
 * because resolving "/.//evil.com" also produces "//evil.com".
 */
export function safeNextPath(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > MAX_PATH_LENGTH) return null;
  if (!raw.startsWith("/") || /[\\\u0000-\u001f\u007f]/.test(raw)) return null;

  let url: URL;
  try {
    url = new URL(raw, PROBE_ORIGIN);
  } catch {
    return null;
  }

  if (url.origin !== PROBE_ORIGIN || url.pathname.startsWith("//")) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}

/**
 * Narrows a safe path to one worth honouring after sign-in. General entry
 * points return null, so that the usual decision applies, and so do pages that
 * would return a signed-in person to the start.
 */
export function requestedDestination(raw: unknown): string | null {
  const path = safeNextPath(raw);
  if (!path || GENERAL_ENTRY_POINTS.has(path)) return null;

  const { pathname } = new URL(path, PROBE_ORIGIN);
  if (pathname === "/sign-in" || pathname === "/sign-up") return null;
  if (pathname === "/api" || pathname.startsWith("/api/")) return null;
  if (pathname.startsWith("/auth/") && pathname !== "/auth/set-password") return null;
  return path;
}
