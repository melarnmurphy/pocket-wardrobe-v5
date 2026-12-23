import { hasBase } from "@/lib/domain/outfits/composition";

/** A one-piece with shoes, or a top and a bottom with shoes. */
export function isRoleCompleteOutfit(garments: { role: string }[]): boolean {
  return hasBase(garments) && garments.some((garment) => garment.role === "shoes");
}
