import { isBackendError } from "@/lib/backend/errors";
import type { ThreadDetail, ThreadSummary } from "@/lib/backend/schemas";
import { userFacingError } from "@/lib/ui/user-facing-error";

/** `code` is the API's error code, which tells a screen whether to ask for an age or refetch. */
export type ActionFailure = { status: "error"; message: string; code: string };
export type ActionResult<Data = object> = ({ status: "success" } & Data) | ActionFailure;

/** What the threads screen shows: the open thread, and the list beside it. */
export type Conversation = { detail: ThreadDetail; threads: ThreadSummary[] };

export type HandoverPlan = {
  place_name: string;
  place_suburb: string;
  place_note?: string | null;
  at: string;
};

/** Everything a person can do inside a thread. */
export type ConversationChange =
  | { type: "send"; body: string; idempotencyKey: string }
  | { type: "offer"; offerCents: number; note?: string; idempotencyKey: string }
  | { type: "accept-offer" | "decline-offer" | "withdraw-offer"; offerId: string }
  | { type: "propose"; plan: HandoverPlan }
  /** Suggests another time for the plan that the person was looking at. */
  | { type: "reschedule"; handoverId: string; plan: HandoverPlan }
  | { type: "agree" | "decline" | "cancel" | "no-show"; handoverId: string }
  | {
      type: "confirm";
      handoverId: string;
      paymentMethod: "cash" | "payid" | "bank transfer";
      paidCents: number;
    }
  /** Ends the reservation without a sale. */
  | { type: "release" }
  | { type: "block"; userId: string };

/**
 * A change can succeed when the refetch after it does not, so the two are
 * reported apart. `conversation` is null when the screen should keep what it has.
 */
export type ConversationResult = ActionResult<{ createdId: string | null }> & {
  conversation: Conversation | null;
};

export function toFailure(error: unknown, fallback: string): ActionFailure {
  if (isBackendError(error)) return { status: "error", message: error.message, code: error.code };
  return { status: "error", message: userFacingError(error, fallback), code: "internal" };
}

export async function attempt<Data extends object>(
  work: () => Promise<Data>,
  fallback: string
): Promise<ActionResult<Data>> {
  try {
    return { status: "success", ...(await work()) };
  } catch (error) {
    return toFailure(error, fallback);
  }
}
