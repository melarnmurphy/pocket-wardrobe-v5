import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthenticationError } from "@/lib/auth";
import { getOrCreateProfile } from "@/lib/domain/profile/service";
import { countWardrobeGarments } from "@/lib/domain/wardrobe/service";
import { OnboardingFlow } from "./onboarding-flow";

export const metadata: Metadata = { title: "Welcome · Garderobe" };

/**
 * Onboarding can be left and resumed. Progress lives on the profile
 * (onboarding_completed_at) and, for the photo step, in the photo batches.
 */
async function loadProgress() {
  try {
    return await Promise.all([getOrCreateProfile(), countWardrobeGarments()]);
  } catch (error) {
    if (error instanceof AuthenticationError) return null;
    throw error;
  }
}

export default async function OnboardingPage() {
  const progress = await loadProgress();
  if (!progress) redirect("/sign-in?next=%2Fonboarding" as never);

  const [profile, garmentCount] = progress;
  if (profile.onboarding_completed_at) redirect("/wardrobe");

  return (
    <OnboardingFlow
      hasGarments={garmentCount > 0}
      suburb={profile.suburb}
      topsSize={profile.tops_size}
    />
  );
}
