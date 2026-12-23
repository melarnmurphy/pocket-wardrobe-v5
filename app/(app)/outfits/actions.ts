"use server";

import { revalidatePath } from "next/cache";
import {
  generateOutfitInputSchema,
  saveOutfitInputSchema,
  type GeneratedOutfit
} from "@/lib/domain/outfits";
import {
  deleteOutfit,
  generateOutfitForUser,
  saveOutfit,
  saveOutfitPlacements
} from "@/lib/domain/outfits/service";
import type { PlacementInput } from "@/lib/domain/outfits";
import { listWardrobeGarments } from "@/lib/domain/wardrobe/service";
import { describeOutfitProblem } from "@/lib/domain/outfits/composition";
import { garmentRole } from "@/lib/domain/outfits/roles";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";
import { userFacingError } from "@/lib/ui/user-facing-error";

/** Generate an outfit. `isPro` is false for this iteration. */
export async function generateOutfitAction(
  rawInput: unknown
): Promise<{ outfit: GeneratedOutfit } | { error: string }> {
  const parsed = generateOutfitInputSchema.safeParse(rawInput);
  if (!parsed.success) return { error: parsed.error.message };
  try {
    const outfit = await generateOutfitForUser(parsed.data, false);
    const problem = describeOutfitProblem(outfit);
    if (problem) return { error: problem };
    return { outfit };
  } catch (e) {
    return { error: userFacingError(e, "we couldn't put that look together. try again.") };
  }
}

/** Return wardrobe garments in the same role as the given garment, excluding it. */
export async function getSwapCandidatesAction(
  role: string,
  excludeGarmentId: string
): Promise<GarmentListItem[]> {
  try {
    const garments = await listWardrobeGarments();
    return garments.filter(
      g => garmentRole(g) === role && g.id !== excludeGarmentId
    );
  } catch {
    return [];
  }
}

/** Persist a generated outfit to the DB. */
export async function saveOutfitAction(
  rawInput: unknown
): Promise<{ id: string } | { error: string }> {
  const parsed = saveOutfitInputSchema.safeParse(rawInput);
  if (!parsed.success) return { error: parsed.error.message };
  try {
    const id = await saveOutfit(parsed.data);
    revalidatePath("/outfits");
    revalidatePath("/calendar");
    return { id };
  } catch (e) {
    return { error: userFacingError(e, "we couldn't save that look. try again.") };
  }
}

/** 6d / w1b — save where each piece was dragged on the look canvas. */
export async function saveOutfitPlacementsAction(
  outfitId: string,
  placements: PlacementInput[]
): Promise<{ status: "success" } | { status: "error"; message: string }> {
  try {
    await saveOutfitPlacements({ outfitId, placements });
    revalidatePath(`/outfits/${outfitId}`);
    return { status: "success" };
  } catch (error) {
    return {
      status: "error",
      message: userFacingError(error, "we couldn't save the arrangement. try again.")
    };
  }
}

export async function deleteOutfitAction(
  previousState: { status: "idle" | "success" | "error"; message: string | null },
  formData: FormData
): Promise<{ status: "idle" | "success" | "error"; message: string | null }> {
  const outfitId = formData.get("outfit_id");

  if (typeof outfitId !== "string") {
    return {
      ...previousState,
      status: "error",
      message: "Missing outfit id."
    };
  }

  try {
    await deleteOutfit(outfitId);
    revalidatePath("/outfits");
    return {
      status: "success",
      message: "Outfit deleted."
    };
  } catch (error) {
    return {
      status: "error",
      message: userFacingError(error, "we couldn't delete that look. try again.")
    };
  }
}
