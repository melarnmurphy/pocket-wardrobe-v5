import type { GarmentListItem } from "@/lib/domain/wardrobe/service";

export const SEASONS = ["spring", "summer", "autumn", "winter"] as const;

const CENTRED_CATEGORIES = new Set(["shoes", "bags", "accessories"]);

/** Shoes, bags and accessories sit in the middle of a tile rather than on its lower edge. */
export function isCentredCategory(category: string): boolean {
  return CENTRED_CATEGORIES.has(category);
}

/** Why a piece cannot be worn today, or null when it can. */
export function unavailableReason(
  garment: Pick<GarmentListItem, "availability" | "seasonally_stored_at">
): string | null {
  if (garment.seasonally_stored_at) return "stored";
  return garment.availability && garment.availability !== "wearable" ? garment.availability : null;
}

/** Turns a stored value such as "simulation_preset" into words. */
export function readableLabel(value: string): string {
  return value.replaceAll("_", " ");
}
