import type { LeftOutPiece, OutfitItemRole } from "@/lib/domain/outfits";
import { canLayerOver, garmentRole } from "@/lib/domain/outfits/roles";
import { isWearableNow } from "@/lib/domain/wardrobe/browse";
import { pieceName } from "@/lib/domain/wardrobe/insights";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";

/*
 * What a look is made of: a one-piece, or a top with a bottom, plus shoes.
 * Outerwear, bags, accessories and jewellery are optional.
 */

type HasRole = { role: string };
export type PlacedPiece<Piece> = { garment: Piece; role: OutfitItemRole };

/** A look can hold several of these. It holds one of everything else. */
const REPEATABLE_ROLES: OutfitItemRole[] = ["accessory", "jewellery", "other"];

/** The body is covered by a one-piece or by a top with a bottom, and never by both. */
export function hasBase(pieces: HasRole[]): boolean {
  const roles = new Set(pieces.map((piece) => piece.role));
  if (roles.has("dress")) return !roles.has("top") && !roles.has("bottom");
  return roles.has("top") && roles.has("bottom");
}

/** The roles a full look still needs. Both "top" and "bottom" means that a one-piece would also do. */
export function missingRoles(pieces: HasRole[]): OutfitItemRole[] {
  const roles = new Set(pieces.map((piece) => piece.role));
  const missing: OutfitItemRole[] = [];
  if (!roles.has("dress")) {
    if (!roles.has("top")) missing.push("top");
    if (!roles.has("bottom")) missing.push("bottom");
  }
  if (!roles.has("shoes")) missing.push("shoes");
  return missing;
}

/** For example, "a dress, or a top and a bottom" or "a pair of shoes". */
export function describeMissing(missing: OutfitItemRole[]): string {
  const needsBoth = missing.includes("top") && missing.includes("bottom");
  const base = needsBoth
    ? "a dress, or a top and a bottom"
    : missing.includes("top")
      ? "a top"
      : missing.includes("bottom")
        ? "a bottom"
        : null;
  const shoes = missing.includes("shoes") ? "a pair of shoes" : null;
  if (base && shoes) return needsBoth ? `${base}, with ${shoes}` : `${base} and ${shoes}`;
  return base ?? shoes ?? "";
}

type ChosenPiece = Pick<
  GarmentListItem,
  "id" | "title" | "category" | "subcategory" | "availability" | "seasonally_stored_at"
>;

/**
 * Places the pieces a person asked for, in the order they were chosen. A piece that cannot be
 * worn, or that clashes with an earlier one, is left out with a sentence that says why.
 */
export function placeChosenPieces<Piece extends ChosenPiece>(
  ids: string[],
  garments: Piece[],
  isRuledOut: (garment: Piece) => boolean = () => false
): { placed: PlacedPiece<Piece>[]; leftOut: LeftOutPiece[] } {
  const byId = new Map(garments.map((garment) => [garment.id, garment]));
  const placed: PlacedPiece<Piece>[] = [];
  const leftOut: LeftOutPiece[] = [];

  for (const id of new Set(ids)) {
    const garment = byId.get(id);
    if (!garment) {
      leftOut.push({
        garment_id: id,
        reason: "not_found",
        message: "One of the pieces you chose is no longer in your wardrobe."
      });
      continue;
    }

    const name = pieceName(garment);
    if (!isWearableNow(garment)) {
      const where = garment.seasonally_stored_at ? "stored for the season" : garment.availability;
      leftOut.push({
        garment_id: id,
        reason: "unavailable",
        message: `Your ${name} is ${where}, so it is left out.`
      });
      continue;
    }
    if (isRuledOut(garment)) {
      leftOut.push({
        garment_id: id,
        reason: "dress_code",
        message: `Your ${name} does not suit this dress code, so it is left out.`
      });
      continue;
    }

    const clash = place(garment, placed);
    if (clash) {
      leftOut.push({
        garment_id: id,
        reason: "conflict",
        message: `Your ${name} cannot be worn with your ${pieceName(clash)}, so it is left out.`
      });
    }
  }

  return { placed, leftOut };
}

/** Adds the piece, or returns the one it clashes with. */
function place<Piece extends ChosenPiece>(garment: Piece, placed: PlacedPiece<Piece>[]): Piece | null {
  const role = garmentRole(garment);
  const clash = placed.find((other) => clashes({ garment, role }, other));
  if (!clash) {
    placed.push({ garment, role });
    return null;
  }

  // A jumper is a top on its own, and a layer once there is a dress or another top under it.
  if (role === "top" && clash.role !== "outerwear" && canLayerOver(garment)) {
    const layer = { garment, role: "outerwear" as const };
    if (!placed.some((other) => clashes(layer, other))) {
      placed.push(layer);
      return null;
    }
  }
  if (clash.role === "top" && (role === "dress" || role === "top") && canLayerOver(clash.garment)) {
    const others = placed.filter((other) => other !== clash);
    const layer = { garment: clash.garment, role: "outerwear" as const };
    if (![...others, layer].some((other) => clashes({ garment, role }, other)) && !others.some((other) => clashes(layer, other))) {
      clash.role = "outerwear";
      placed.push({ garment, role });
      return null;
    }
  }
  return clash.garment;
}

function clashes(left: PlacedPiece<ChosenPiece>, right: PlacedPiece<ChosenPiece>): boolean {
  if (left.role === right.role) {
    if (left.role === "outerwear") {
      // A knit or a blazer goes under a coat. Two coats do not go together.
      return canLayerOver(left.garment) === canLayerOver(right.garment);
    }
    return !REPEATABLE_ROLES.includes(left.role);
  }
  const roles = [left.role, right.role];
  return roles.includes("dress") && (roles.includes("top") || roles.includes("bottom"));
}

/** The sentence to show in place of a look, or null when the look can be worn. */
export function describeOutfitProblem(outfit: {
  garments: HasRole[];
  built_around?: string[];
  left_out?: LeftOutPiece[];
}): string | null {
  const leftOut = outfit.left_out ?? [];
  if (leftOut.length && !outfit.built_around?.length) {
    return `${leftOut.map((piece) => piece.message).join(" ")} Choose another piece, or start without one.`;
  }
  if (!hasBase(outfit.garments)) {
    return `Your wardrobe has no full look for this day yet. It still needs ${describeMissing(missingRoles(outfit.garments))}.`;
  }
  return null;
}
