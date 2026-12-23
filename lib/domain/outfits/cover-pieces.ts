import type { OutfitItemRole } from "@/lib/domain/outfits";

/** The four places on a look's cover, and which roles may fill each. */
const COVER_ROLES: OutfitItemRole[][] = [
  ["top", "dress"],
  ["bottom"],
  ["outerwear", "shoes"],
  ["accessory", "bag", "jewellery", "other"]
];

/** Chooses the pieces for a look's cover. A place that no piece fits stays null. */
export function coverPieces<Item extends { role: OutfitItemRole }>(items: Item[]): Array<Item | null> {
  return COVER_ROLES.map((roles) => items.find((item) => roles.includes(item.role)) ?? null);
}
