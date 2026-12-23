"use server";

import { attempt, type ActionResult } from "@/app/local/action-result";
import { ID_CHECK_CONSENT_VERSION } from "@/components/garderobe/identity/consent";
import { getIdentityCheck, removeIdentityCheck, startIdentityCheck } from "@/lib/backend";
import type { IdentityCheck } from "@/lib/backend/schemas";

/** The check as it stands now, or null when it could not be read. */
export async function readIdentityCheckAction(): Promise<IdentityCheck | null> {
  // The backend client has already logged the reason.
  return getIdentityCheck().catch(() => null);
}

/** Records the consent and returns the address of Stripe's own page. */
export async function startIdentityCheckAction(consentVersion: string): Promise<ActionResult<{ url: string }>> {
  // A page left open across a release shows older wording, which is not what this would record.
  if (consentVersion !== ID_CHECK_CONSENT_VERSION) {
    return {
      status: "error",
      code: "invalid",
      message: "What you agree to has changed since this page opened. Refresh the page, then read it again."
    };
  }
  return attempt(
    () => startIdentityCheck(ID_CHECK_CONSENT_VERSION),
    "We could not reach the ID check just now. Try again shortly."
  );
}

/** Forgets the check, and with it the badge. */
export async function removeIdentityCheckAction(): Promise<ActionResult> {
  return attempt(async () => {
    await removeIdentityCheck();
    return {};
  }, "We could not remove your ID check just now. Try again shortly.");
}
