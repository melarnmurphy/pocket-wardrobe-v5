import { NextResponse, type NextRequest } from "next/server";
import { isBackendError } from "@/lib/backend/errors";
import { decideIdentityEvent, redactIdentityEvent } from "@/lib/backend/identity-events";
import type { IdentityDecision } from "@/lib/backend/schemas";
import { logger } from "@/lib/observability/logger";
import { createServiceClient } from "@/lib/supabase/service";

const MAX_BYTES = 64 * 1024;

function refuse(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

/**
 * Stores the outcome of an optional ID check. The Python API verifies the
 * signature and decides, but holds no service-role key, so this route stores
 * the decision. Any failure returns an error, and Stripe delivers again.
 */
export async function POST(request: NextRequest) {
  const signature = request.headers.get("stripe-signature");
  if (!signature) return refuse(400, "Missing signature.");
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) {
    return refuse(413, "Message too large.");
  }
  const body = await request.arrayBuffer();
  if (body.byteLength > MAX_BYTES) return refuse(413, "Message too large.");

  const message = { body, signature };
  try {
    const decision = await decideIdentityEvent(message);
    if (decision) {
      await store(decision);
      // The provider's copy goes last, because an erased session cannot be read again.
      await redactIdentityEvent(message);
    }
    return NextResponse.json({ received: true });
  } catch (error) {
    if (isBackendError(error, "unauthenticated")) return refuse(400, "Invalid signature.");
    logger.error("identity_webhook_failed", error);
    return refuse(500, "The message could not be processed.");
  }
}

/** Finds nothing to update for a repeat or a closed account, which is not a failure. */
async function store(decision: IdentityDecision): Promise<void> {
  const { error } = await createServiceClient().rpc("record_identity_check", {
    p_user_id: decision.user_id,
    p_reference: decision.reference,
    p_mode: decision.mode,
    p_status: decision.status,
    p_failure_reason: decision.failure_reason
  });
  if (error) throw new Error(`record_identity_check failed with code ${error.code}`);
}
