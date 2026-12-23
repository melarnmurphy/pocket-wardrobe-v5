import { forwardSigned, parseBody } from "./request";
import { identityEventSchema, type IdentityDecision } from "./schemas";

/**
 * For the identity webhook only. These calls carry the provider's signature in
 * place of a person's token, so they stay out of the index.
 */
export type SignedMessage = { body: ArrayBuffer; signature: string };

/** Returns the outcome to store, or null when the message needs no action. */
export async function decideIdentityEvent(message: SignedMessage): Promise<IdentityDecision | null> {
  const response = await forwardSigned("/identity/events", message);
  return (await parseBody("POST", response, identityEventSchema)).decision;
}

/** Erases the provider's copy, so call it only after the outcome is stored. */
export async function redactIdentityEvent(message: SignedMessage): Promise<void> {
  await forwardSigned("/identity/events/redact", message);
}
