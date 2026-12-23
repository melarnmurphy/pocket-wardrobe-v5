import { IdentityCheckPanel } from "@/components/garderobe/identity/identity-check-panel";
import { IdentityCheckUnread } from "@/components/garderobe/identity/identity-check-unread";
import type { IdentityCheck as Check } from "@/lib/backend/schemas";
import type { Profile } from "@/lib/domain/profile";
import { readIdentityCheckAction, removeIdentityCheckAction, startIdentityCheckAction } from "./identity-actions";

/**
 * The optional ID check. It shows nothing where the check is switched off. When
 * the check cannot be read it shows nothing either, except to someone who has
 * just come back from Stripe and is waiting for an answer.
 */
export async function IdentityCheck({
  check,
  profile,
  isReturning
}: {
  /** Asked for before the rest of the page, so that both usually arrive together. */
  check: Promise<Check | null>;
  profile: Pick<Profile, "age_confirmed_at" | "age_declined_at">;
  /** True on the address that Stripe sends people back to, which IDENTITY_RETURN_URL sets. */
  isReturning: boolean;
}) {
  const initialCheck = await check;
  const shared = {
    ageConfirmed: Boolean(profile.age_confirmed_at),
    ageDeclined: Boolean(profile.age_declined_at),
    readAction: readIdentityCheckAction,
    startAction: startIdentityCheckAction,
    removeAction: removeIdentityCheckAction
  };

  if (!initialCheck) return isReturning ? <IdentityCheckUnread {...shared} /> : null;
  return initialCheck.available ? <IdentityCheckPanel initialCheck={initialCheck} {...shared} /> : null;
}
