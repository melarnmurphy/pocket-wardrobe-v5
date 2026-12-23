import { createHash, timingSafeEqual } from "node:crypto";

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

/** Hashing first gives both sides one length, so the comparison does not reveal the secret's length. */
function matches(supplied: string | null, expected: string) {
  return supplied !== null && timingSafeEqual(digest(supplied), digest(expected));
}

/**
 * Accepts `Authorization: Bearer <secret>`, which Vercel cron sends, or `x-cron-secret: <secret>`.
 * Refuses every request when no secret is configured.
 */
export function isAuthorisedCronRequest(request: Request, secret: string | undefined): boolean {
  if (!secret) return false;
  return (
    matches(request.headers.get("authorization"), `Bearer ${secret}`) ||
    matches(request.headers.get("x-cron-secret"), secret)
  );
}
