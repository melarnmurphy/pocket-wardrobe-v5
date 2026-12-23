import type { ServiceContext } from "@/lib/domain/service-context";
import { requestedDestination } from "@/lib/domain/auth/next-path";
import { logger } from "@/lib/observability/logger";

type SupabaseServerClient = ServiceContext["supabase"];

type SignedInUser = {
  id: string;
  user_metadata?: Record<string, unknown> | null;
};

/**
 * The one decision about where a person goes once they are signed in. Owning a
 * garment counts as having started, so someone who never pressed the last
 * onboarding button is not sent back there at every sign-in.
 */
export function decideDestination({
  requested,
  onboardingCompleted,
  hasGarments
}: {
  requested: string | null;
  onboardingCompleted: boolean;
  hasGarments: boolean;
}): string {
  if (requested) return requested;
  return onboardingCompleted || hasGarments ? "/wardrobe" : "/onboarding";
}

/** Reads only what the decision needs, and nothing at all when a page was requested. */
export async function resolveDestination(
  supabase: SupabaseServerClient,
  userId: string,
  rawNext: unknown
): Promise<string> {
  const requested = requestedDestination(rawNext);
  if (requested) return requested;

  try {
    const [profile, garments] = await Promise.all([
      supabase.from("profiles").select("onboarding_completed_at").eq("user_id", userId).maybeSingle(),
      supabase.from("garments").select("id").eq("user_id", userId).is("deleted_at", null).limit(1)
    ]);

    if (profile.error) throw new Error(profile.error.message);
    if (garments.error) throw new Error(garments.error.message);

    const row = profile.data as { onboarding_completed_at: string | null } | null;
    return decideDestination({
      requested,
      onboardingCompleted: Boolean(row?.onboarding_completed_at),
      hasGarments: Boolean(garments.data?.length)
    });
  } catch (error) {
    // The person is already signed in, so a failed lookup must not strand them.
    logger.error("sign_in_destination_lookup_failed", error);
    return "/wardrobe";
  }
}

/**
 * Copies the name given at sign-up into a profile that does not exist yet. An
 * existing profile is left alone, because the person may have edited it since.
 * Older sign-ups also gave a suburb, which is ignored because it was never
 * checked. Onboarding and nearby both ask for it.
 */
async function seedProfile(supabase: SupabaseServerClient, user: SignedInUser): Promise<void> {
  const localName = user.user_metadata?.local_name;
  if (typeof localName !== "string" || !localName.trim()) return;

  const { error } = await supabase
    .from("profiles")
    .upsert({ user_id: user.id, local_name: localName } as never, {
      onConflict: "user_id",
      ignoreDuplicates: true
    });

  if (error) logger.error("sign_up_profile_seed_failed", new Error(error.message));
}

/** Runs after every successful sign-in, whichever route it came through. */
export async function completeSignIn(
  supabase: SupabaseServerClient,
  user: SignedInUser,
  rawNext: unknown
): Promise<string> {
  const [destination] = await Promise.all([
    resolveDestination(supabase, user.id, rawNext),
    seedProfile(supabase, user)
  ]);
  return destination;
}
