import { z } from "zod";
import { getBackendEnv } from "@/lib/env";
import { logger } from "@/lib/observability/logger";
import { createClient } from "@/lib/supabase/server";
import { BACKEND_ERROR_CODES, BackendError } from "./errors";

const TIMEOUT_MS = 10_000;
const UNAVAILABLE_MESSAGE = "Garderobe could not be reached just now. Please try again shortly.";

type Query = Record<string, string | number | readonly string[] | undefined>;
type RequestOptions = { query?: Query; body?: unknown };
type RawRequest = { query?: Query; headers: Record<string, string>; body?: BodyInit };

const errorBodySchema = z.object({
  error: z.object({ code: z.enum(BACKEND_ERROR_CODES), message: z.string().min(1) })
});

/**
 * Reads the token from the session cookie. The Python API verifies it, so
 * getSession() is safe here even though it does not verify the token itself.
 */
async function getAccessToken(): Promise<string> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new BackendError("unauthenticated", "Your session has expired. Please sign in again.", {
      status: 401
    });
  }
  return token;
}

async function send(method: string, path: string, options: RequestOptions): Promise<Response> {
  const token = await getAccessToken();
  const hasBody = options.body !== undefined;
  return dispatch(method, path, {
    query: options.query,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(hasBody ? { "Content-Type": "application/json" } : {})
    },
    body: hasBody ? JSON.stringify(options.body) : undefined
  });
}

/** Sends one request and turns every failure into a BackendError. */
async function dispatch(method: string, path: string, options: RawRequest): Promise<Response> {
  // The address can carry a path of its own, which a leading slash would drop.
  const url = new URL(`${getBackendEnv().BACKEND_URL.replace(/\/+$/, "")}/v1${path}`);
  for (const [name, value] of Object.entries(options.query ?? {})) {
    if (value === undefined) continue;
    for (const item of Array.isArray(value) ? value : [value]) url.searchParams.append(name, String(item));
  }

  const requestId = crypto.randomUUID();
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: { ...options.headers, "X-Request-ID": requestId },
      body: options.body,
      cache: "no-store",
      // A redirect would carry the person's token to an address we did not choose.
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS)
    });
  } catch (cause) {
    logger.error("backend_unreachable", cause, { method, requestId });
    throw new BackendError("unavailable", UNAVAILABLE_MESSAGE, { requestId, cause });
  }

  if (response.ok) return response;

  const parsed = errorBodySchema.safeParse(await response.json().catch(() => null));
  const { status } = response;
  // A proxy in front of the API can answer with its own page, which is not safe to show.
  if (!parsed.success) {
    throw new BackendError("unavailable", UNAVAILABLE_MESSAGE, { status, requestId });
  }
  const { code, message } = parsed.data.error;
  throw new BackendError(code, message, { status, requestId });
}

/** Calls a route that returns a body, and checks the body's shape. */
export async function requestJson<Schema extends z.ZodTypeAny>(
  method: string,
  path: string,
  schema: Schema,
  options: RequestOptions = {}
): Promise<z.output<Schema>> {
  return parseBody(method, await send(method, path, options), schema);
}

/**
 * Forwards a signed message from an outside service. The bytes stay exactly as
 * they came, because the signature covers them, and no person is signed in.
 */
export async function forwardSigned(
  path: string,
  message: { body: ArrayBuffer; signature: string }
): Promise<Response> {
  return dispatch("POST", path, {
    headers: { "Content-Type": "application/json", "Stripe-Signature": message.signature },
    body: message.body
  });
}

export async function parseBody<Schema extends z.ZodTypeAny>(
  method: string,
  response: Response,
  schema: Schema
): Promise<z.output<Schema>> {
  const parsed = schema.safeParse(await response.json().catch(() => null));
  if (parsed.success) return parsed.data;

  const cause = new Error(parsed.error.issues.map((issue) => issue.path.join(".")).join(", "));
  logger.error("backend_unexpected_shape", cause, { method });
  throw new BackendError("unavailable", UNAVAILABLE_MESSAGE, { status: response.status, cause });
}

/** Calls a route that returns nothing. */
export async function requestNothing(
  method: string,
  path: string,
  options: RequestOptions = {}
): Promise<void> {
  await send(method, path, options);
}

/** Refuses anything that is not a UUID, so an ID can never change the path. */
export function idSegment(id: string): string {
  const parsed = z.string().uuid().safeParse(id);
  if (!parsed.success) {
    throw new BackendError("not_found", "That could not be found.", { status: 404 });
  }
  return parsed.data;
}
