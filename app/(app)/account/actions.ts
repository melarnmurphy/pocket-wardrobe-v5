"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isBackendError, searchSuburbs, unblockUser } from "@/lib/backend";
import { updateAccountProfile } from "@/lib/domain/account/service";
import { setEmailAlerts } from "@/lib/domain/email-alerts/service";
import { userFacingError } from "@/lib/ui/user-facing-error";

const updateAccountProfileSchema = z.object({
  display_name: z.string().trim().max(80).optional(),
  preferred_location: z.string().trim().max(160).optional(),
  region: z.enum(["AU", "NZ"]).optional(),
  temperature_unit: z.enum(["C", "F"]).optional(),
  currency_unit: z.enum(["AUD", "NZD"]).optional()
});

export type AccountProfileActionState = {
  status: "idle" | "success" | "error";
  message: string | null;
};

export async function updateAccountProfileAction(
  _previousState: AccountProfileActionState,
  formData: FormData
): Promise<AccountProfileActionState> {
  try {
    const values = updateAccountProfileSchema.parse({
      display_name: formData.get("display_name") ?? undefined,
      preferred_location: formData.get("preferred_location") ?? undefined,
      region: formData.get("region") || undefined,
      temperature_unit: formData.get("temperature_unit") || undefined,
      currency_unit: formData.get("currency_unit") || undefined
    });

    await updateAccountProfile({
      display_name: values.display_name?.trim() || null,
      preferred_location: values.preferred_location?.trim() || null,
      region: values.region,
      temperature_unit: values.temperature_unit,
      currency_unit: values.currency_unit
    });

    revalidatePath("/account");
    revalidatePath("/outfits");
    revalidatePath("/");

    return { status: "success", message: "Account details updated." };
  } catch (error) {
    return {
      status: "error",
      message: userFacingError(error, "we couldn't update your account details. try again.")
    };
  }
}

export type SuburbSearchResult =
  | { status: "success"; suburbs: { name: string; postcode: string }[] }
  | { status: "error"; message: string };

/** Finds the suburbs that local selling covers, for the suburb picker. */
export async function searchSuburbsAction(query: string): Promise<SuburbSearchResult> {
  try {
    const suburbs = await searchSuburbs(z.string().max(120).parse(query));
    return { status: "success", suburbs: suburbs.map(({ name, postcode }) => ({ name, postcode })) };
  } catch (error) {
    return {
      status: "error",
      message: isBackendError(error, "unauthenticated")
        ? error.message
        : "We could not load suburbs just now. Try again shortly."
    };
  }
}

export type UnblockResult = { status: "success" } | { status: "error"; message: string };

export async function unblockPersonAction(userId: string): Promise<UnblockResult> {
  try {
    await unblockUser(userId);
  } catch (error) {
    return {
      status: "error",
      message: isBackendError(error) ? error.message : "We could not unblock that person. Try again shortly."
    };
  }

  revalidatePath("/account");
  revalidatePath("/local/nearby");
  revalidatePath("/local/threads");
  return { status: "success" };
}

export async function setEmailAlertsAction(
  enabled: boolean
): Promise<{ status: "success" } | { status: "error"; message: string }> {
  try {
    await setEmailAlerts(z.boolean().parse(enabled));
  } catch (error) {
    return { status: "error", message: userFacingError(error, "We could not save that. Try again.") };
  }
  revalidatePath("/account");
  return { status: "success" };
}
