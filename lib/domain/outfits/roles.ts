import type { OutfitGarmentPreview, OutfitItemRole } from "@/lib/domain/outfits";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";

type NamedGarment = Pick<GarmentListItem, "category" | "subcategory" | "title">;

/** Matches whole words, so that "ring" is not found in "string" or "cap" in "cape". */
function words(...alternatives: string[]): RegExp {
  return new RegExp(`\\b(?:${alternatives.join("|")})(?:s|es)?\\b`);
}

/**
 * Checked in order. "[a-z]*" also accepts a joined word such as "raincoat" or "sweatshirt".
 * "Short" and "flat" usually describe another piece, so they count only as plurals or as the
 * last word.
 */
const ROLE_PATTERNS: Array<[OutfitItemRole, RegExp]> = [
  ["dress",     words("[a-z]*dress", "gown", "jumpsuit", "playsuit", "romper")],
  ["top",       words("[a-z]*shirt", "blouse", "top", "tee", "jumper", "sweater", "pullover", "turtleneck", "tank", "bodysuit", "crop", "hoodie", "cami", "camisole")],
  ["bottom",    words("bottom", "[a-z]*trouser", "[a-z]*jean", "[a-z]*skirt", "[a-z]*shorts", "short$", "chino", "legging", "[a-z]*pant")],
  ["outerwear", words("outerwear", "[a-z]*coat", "[a-z]*jacket", "blazer", "vest", "puffer", "trench", "anorak", "mac", "cape", "cardigan", "cardi", "knitwear", "knit", "knitted")],
  ["shoes",     words("[a-z]*shoe", "[a-z]*boot", "bootie", "footwear", "trainer", "sandal", "loafer", "heel", "flats", "flat$", "mule", "pump", "sneaker")],
  ["bag",       words("[a-z]*bag", "clutch", "tote", "backpack", "purse", "crossbody")],
  ["accessory", words("accessory", "accessorie", "[a-z]*scarf", "scarve", "belt", "(?:sun)?hat", "cap", "glove", "[a-z]*glasses", "(?:neck|bow)?tie", "[a-z]*watch")],
  ["jewellery", words("jewellery", "jewelry", "necklace", "ring", "earring", "bracelet", "pendant", "chain")],
  // Denim is a fabric, so it only decides the role when nothing else does.
  ["bottom",    words("denim")]
];

/** "Dress" describes these pieces. It does not make them a dress. */
const DRESS_AS_ADJECTIVE = /\bdress (?=shirt|shoe|boot|pant|trouser|sock|watch|belt)/g;
const NIGHTWEAR = /\b(dressing gown|night ?gown|night ?dress|bath ?robe)\b/;
const KNIT = /knit|cardi/;

export function describeGarmentText(garment: Partial<NamedGarment>): string {
  return [garment.category, garment.subcategory, garment.title].filter(Boolean).join(" ").toLowerCase();
}

function roleFromText(text: string): OutfitItemRole {
  const cleaned = text.toLowerCase().replaceAll("_", " ").replace(DRESS_AS_ADJECTIVE, "").trim();
  return ROLE_PATTERNS.find(([, pattern]) => pattern.test(cleaned))?.[0] ?? "other";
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
