"use server";

import { revalidatePath } from "next/cache";
import { isBackendError, setMySuburb } from "@/lib/backend";
import {
  clearSuburb,
  completeOnboarding,
  getOrCreateProfile,
  updateLocalName,
  updateLocalPrivacy,
  updateSizes
} from "@/lib/domain/profile/service";
import { userFacingError } from "@/lib/ui/user-facing-error";

export type ProfileActionState = {
  status: "idle" | "success" | "error";
  message: string | null;
};

/**
 * Saves the suburb, and returns what to tell the person when that fails. A
 * suburb that is already saved with its centre is left alone, so the rest of a
 * form still saves while the Python API is down.
 */
async function saveSuburb(typed: string): Promise<string | null> {
  try {
    const wanted = typed.trim();
    const saved = await getOrCreateProfile();

    if (!wanted) {
      if (saved.suburb) await clearSuburb();
      return null;
    }

    const isPlaced = saved.suburb_lat !== null && saved.suburb_lng !== null;
    const isUnchanged = saved.suburb?.trim().toLowerCase() === wanted.toLowerCase();
    if (!isUnchanged || !isPlaced) await setMySuburb(wanted);
    return null;
  } catch (error) {
    // The API writes its messages for people.
    if (isBackendError(error)) return error.message;
    return userFacingError(error, "We could not save your suburb. Try again shortly.");
  }
}

/** The name and the suburb are saved apart, so a suburb we cannot place never loses the name. */
export async function updateProfileAction(
  _previousState: ProfileActionState,
  formData: FormData
): Promise<ProfileActionState> {
  try {
    await updateLocalName(formData.get("local_name"));
  } catch (error) {
    return {
      status: "error",
      message: userFacingError(error, "we couldn't save your profile. try again.")
    };
  }

  const problem = await saveSuburb(String(formData.get("suburb") ?? ""));
  revalidatePath("/account");
  return problem
    ? { status: "error", message: `Your name is saved, but not the suburb. ${problem}` }
    : { status: "success", message: "Saved." };
}

/** The suburb on its own, for onboarding. */
export async function updateSuburbAction(suburb: string): Promise<ProfileActionState> {
  const problem = await saveSuburb(suburb);
  return problem ? { status: "error", message: problem } : { status: "success", message: null };
}

export async function updateSizesAction(
  _previousState: ProfileActionState,
  formData: FormData
): Promise<ProfileActionState> {
  try {
    await updateSizes({
      tops_size: formData.get("tops_size"),
      bottoms_size: formData.get("bottoms_size"),
      shoes_size: formData.get("shoes_size"),
      tops_size_system: formData.get("tops_size_system") || "AU",
      bottoms_size_system: formData.get("bottoms_size_system") || "AU",
      shoes_size_system: formData.get("shoes_size_system") || "AU",
      height_cm: formData.get("height_cm") || null,
      one_size_either_way: formData.get("one_size_either_way") === "on"
    } as never);
    revalidatePath("/account");
    return { status: "success", message: "Sizes saved." };
  } catch (error) {
    return {
      status: "error",
      message: userFacingError(error, "we couldn't save your sizes. try again.")
    };
  }
}

export async function updateLocalPrivacyAction(
  _previousState: ProfileActionState,
  formData: FormData
): Promise<ProfileActionState> {
  try {
    await updateLocalPrivacy({
      show_suburb: formData.get("show_suburb") === "on",
      show_wear_count: formData.get("show_wear_count") === "on"
    });
    revalidatePath("/account");
    return { status: "success", message: "Privacy settings saved." };
  } catch (error) {
    return {
      status: "error",
      message: userFacingError(error, "we couldn't save your privacy settings. try again.")
    };
  }
}

export async function completeOnboardingAction(): Promise<ProfileActionState> {
  try {
    await completeOnboarding();
    return { status: "success", message: null };
  } catch (error) {
    return {
      status: "error",
      message: userFacingError(error, "we couldn't finish setting up your account. try again.")
    };
  }
}
