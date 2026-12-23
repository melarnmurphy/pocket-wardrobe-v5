import type { OutfitGarmentPreview, OutfitItemRole } from "@/lib/domain/outfits";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";

type NamedGarment = Pick<GarmentListItem, "category" | "subcategory" | "title">;

const ROLE_KEYWORDS: Array<[OutfitItemRole, string[]]> = [
  ["dress",     ["dress", "gown", "jumpsuit", "playsuit", "romper"]],
  ["top",       ["shirt", "blouse", "top", "tee", "t-shirt", "jumper", "sweater", "turtleneck", "tank", "bodysuit", "crop"]],
  ["bottom",    ["bottom", "trouser", "jean", "skirt", "short", "chino", "legging", "pant"]],
  ["outerwear", ["outerwear", "coat", "jacket", "blazer", "waistcoat", "vest", "puffer", "trench", "anorak", "mac", "cardigan", "cardi", "knitwear", "knit"]],
  ["shoes",     ["shoe", "boot", "trainer", "sandal", "loafer", "heel", "flat", "mule", "sneaker"]],
  ["bag",       ["bag", "handbag", "clutch", "tote", "backpack", "purse"]],
  ["accessory", ["scarf", "belt", "hat", "cap", "glove", "sunglasses", "tie", "watch"]],
  ["jewellery", ["necklace", "ring", "earring", "bracelet", "pendant", "chain"]],
];

/** "Dress" describes these pieces. It does not make them a dress. */
const DRESS_AS_ADJECTIVE = /\bdress (?=shirt|shoe|boot|pant|trouser|sock|watch|belt)/g;
const NIGHTWEAR = /\b(dressing gown|night ?gown|night ?dress|bath ?robe)\b/;
const KNIT = /knit|cardi/;

export function describeGarmentText(garment: Partial<NamedGarment>): string {
  return [garment.category, garment.subcategory, garment.title].filter(Boolean).join(" ").toLowerCase();
}

function roleFromText(text: string): OutfitItemRole {
  const cleaned = text.toLowerCase().replace(DRESS_AS_ADJECTIVE, "");
  return ROLE_KEYWORDS.find(([, keywords]) => keywords.some((keyword) => cleaned.includes(keyword)))?.[0] ?? "other";
}

/**
 * Decides what a piece does in a look. The category is trusted first, because a title such as
 * "dress shoes" or "skirt with a top stitch" can name another kind of piece. Knitwear is the
 * exception: its title says whether it is a jumper or a cardigan.
 */
export function categoryToRole(
  category: string,
  subcategory?: string | null,
  title?: string | null
): OutfitItemRole {
  const everything = describeGarmentText({ category, subcategory, title });
  if (NIGHTWEAR.test(everything)) return "other";

  const fromCategory = roleFromText(category);
  if (fromCategory !== "other" && !KNIT.test(category.toLowerCase())) return fromCategory;
  return roleFromText(everything);
}

export function garmentRole(garment: NamedGarment): OutfitItemRole {
  return categoryToRole(garment.category, garment.subcategory, garment.title);
}

const LAYERS = ["cardigan", "cardi", "knitwear", "knit", "waistcoat", "vest", "blazer"];

export function isLayeringGarment(garment: NamedGarment): boolean {
  const text = describeGarmentText(garment);
  return LAYERS.some((term) => text.includes(term));
}

/** A knit can go over a dress or a top, even when it is usually worn as the top itself. */
export function canLayerOver(garment: NamedGarment): boolean {
  return /jumper|sweater|pullover/.test(describeGarmentText(garment)) || isLayeringGarment(garment);
}

export function formatOutfitRoleLabel(
  garment: Pick<OutfitGarmentPreview, "role" | "category" | "title">
) {
  if (garment.role === "outerwear" && isLayeringGarment(garment)) return "Layer";
  return garment.role === "other" ? "Piece" : garment.role;
}
