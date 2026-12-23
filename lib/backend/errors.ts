export const BACKEND_ERROR_CODES = [
  "unauthenticated",
  "forbidden",
  /** The person has not said whether they are 18 or over, so open the age dialog. */
  "age_check_required",
  /** The person is under 18, so asking again would not help. */
  "age_restricted",
  "not_found",
  "conflict",
  "invalid",
  "rate_limited",
  "unavailable",
  "internal"
] as const;
export type BackendErrorCode = (typeof BACKEND_ERROR_CODES)[number];

/**
 * A refusal from the Python API. The message is written for people, so a screen
 * can show it as it is. The request ID finds the matching line in the API's log.
 */
export class BackendError extends Error {
  readonly code: BackendErrorCode;
  readonly status: number | null;
  readonly requestId: string | null;

  constructor(
    code: BackendErrorCode,
    message: string,
    details: { status?: number | null; requestId?: string | null; cause?: unknown } = {}
  ) {
    super(message, { cause: details.cause });
    this.name = "BackendError";
    this.code = code;
    this.status = details.status ?? null;
    this.requestId = details.requestId ?? null;
  }
}

export function isBackendError(error: unknown, code?: BackendErrorCode): error is BackendError {
  return error instanceof BackendError && (code === undefined || error.code === code);
}
