import { buildSeedStyleRules } from "@/lib/domain/style-rules/knowledge";
import type { StyleRuleListItem } from "@/lib/domain/style-rules/service";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";

export const NOW = Date.parse("2026-12-23T02:00:00Z");

/** The rules that ship with the app. */
export const seedRules = buildSeedStyleRules().map((rule, index) => ({
  ...rule,
  id: `seed-${index}`,
  active: true
})) as unknown as StyleRuleListItem[];

export function piece(
  id: string,
  category: string,
  title: string,
  overrides: Partial<GarmentListItem> = {}
): GarmentListItem {
  return {
    id,
    category,
    title,
    subcategory: null,
    fit: null,
    formality_level: null,
    seasonality: [],
    wardrobe_status: "active",
    availability: "wearable",
    seasonally_stored_at: null,
    purchase_price: null,
    purchase_currency: null,
    wear_count: 3,
    last_worn_at: null,
    primary_colour_family: null,
    primary_colour_hex: null,
    preview_url: null,
    ...overrides
  } as GarmentListItem;
}

/** The wardrobe from the screen where a gown was suggested with a blouse and a skirt. */
export const blouse = piece("blouse", "tops", "Sheer blouse");
export const skirt = piece("skirt", "bottoms", "Bias skirt");
export const heels = piece("heels", "shoes", "Black heels");
export const gown = piece("gown", "dresses", "Black evening gown with a long train", {
  purchase_price: 890,
  wear_count: 1
});
export const shirtDress = piece("shirt-dress", "dresses", "Shirt dress");
export const jumper = piece("jumper", "knitwear", "Wool jumper");
export const cardigan = piece("cardigan", "knitwear", "Navy cardigan");
export const coat = piece("coat", "outerwear", "Trench coat");
