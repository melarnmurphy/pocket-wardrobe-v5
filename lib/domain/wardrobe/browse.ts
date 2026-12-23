import { compareNeglected } from "@/lib/domain/outfits/neglect";
import { garmentInCollection } from "@/lib/domain/wardrobe/collections-filter";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";

export type WardrobeFilters = {
  query: string;
  occasion: string;
  type: string;
  season: string;
  colour: string;
  fabric: string;
  availability: string;
  collection: string;
  favouritesOnly: boolean;
};

/** A filter set to "all" matches every piece. The grid opens on pieces that can be worn today. */
export const DEFAULT_WARDROBE_FILTERS: WardrobeFilters = {
  query: "",
  occasion: "all",
  type: "all",
  season: "all",
  colour: "all",
  fabric: "all",
  availability: "wearable",
  collection: "all",
  favouritesOnly: false
};

type CostedGarment = Pick<GarmentListItem, "cost_per_wear" | "purchase_price" | "wear_count">;
type AvailabilityGarment = Pick<GarmentListItem, "availability" | "seasonally_stored_at">;
type SortableGarment = CostedGarment & Pick<GarmentListItem, "favourite_score" | "created_at">;
type FilterableGarment = AvailabilityGarment &
  Pick<
    GarmentListItem,
    | "id"
    | "title"
    | "brand"
    | "category"
    | "subcategory"
    | "material"
    | "formality_level"
    | "seasonality"
    | "primary_colour_family"
    | "favourite_score"
  >;

/** The stored cost per wear, or the price spread over the wears so far, counting at least one. */
export function costPerWear(garment: CostedGarment): number | null {
  if (garment.cost_per_wear != null) return garment.cost_per_wear;
  if (garment.purchase_price == null) return null;
  return garment.purchase_price / Math.max(garment.wear_count, 1);
}

export function isWearableNow(garment: AvailabilityGarment): boolean {
  return (garment.availability ?? "wearable") === "wearable" && !garment.seasonally_stored_at;
}

export function hasActiveFilters(filters: WardrobeFilters): boolean {
  return (Object.keys(DEFAULT_WARDROBE_FILTERS) as Array<keyof WardrobeFilters>).some((key) => {
    const value = filters[key];
    return (typeof value === "string" ? value.trim() : value) !== DEFAULT_WARDROBE_FILTERS[key];
  });
}

export function filterGarments<T extends FilterableGarment>(
  garments: T[],
  filters: WardrobeFilters,
  collections: Array<{ id: string; garmentIds: string[] }>
): T[] {
  const query = filters.query.trim().toLowerCase();
  const matches = (filter: string, value: string | null | undefined) =>
    filter === "all" || value === filter;

  return garments.filter((garment) => {
    const searchable = [
      garment.title,
      garment.brand,
      garment.category,
      garment.subcategory,
      garment.material,
      garment.formality_level
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return (
      searchable.includes(query) &&
      matches(filters.occasion, garment.formality_level) &&
      matches(filters.type, garment.category) &&
      matches(filters.colour, garment.primary_colour_family) &&
      matches(filters.fabric, garment.material) &&
      (filters.season === "all" || garment.seasonality.includes(filters.season)) &&
      (filters.availability === "wearable"
        ? isWearableNow(garment)
        : matches(filters.availability, garment.availability)) &&
      (!filters.favouritesOnly || (garment.favourite_score ?? 0) > 0) &&
      (filters.collection === "all" ||
        garmentInCollection(garment.id as string, filters.collection, collections))
    );
  });
}

const newestFirst = (left: SortableGarment, right: SortableGarment) =>
  new Date(right.created_at).getTime() - new Date(left.created_at).getTime();

/** Returns a new array. A piece with no price sorts last in either cost order. */
export function sortGarments<T extends SortableGarment>(garments: T[], sortBy: string): T[] {
  return [...garments].sort((left, right) => {
    switch (sortBy) {
      case "cost_desc":
        return (costPerWear(right) ?? -1) - (costPerWear(left) ?? -1);
      case "cost_asc":
        return (
          (costPerWear(left) ?? Number.MAX_SAFE_INTEGER) -
          (costPerWear(right) ?? Number.MAX_SAFE_INTEGER)
        );
      case "favourites":
        return (right.favourite_score ?? 0) - (left.favourite_score ?? 0);
      case "least_worn":
        return left.wear_count - right.wear_count || newestFirst(left, right);
      case "most_worn":
        return right.wear_count - left.wear_count;
      case "neglected":
        return compareNeglected(left, right);
      case "price_desc":
        return (right.purchase_price ?? -1) - (left.purchase_price ?? -1);
      default:
        return newestFirst(left, right);
    }
  });
}

/** For example, "12 wearable now · 2 in the wash". Only the first count shows when it is zero. */
export function summariseAvailability(garments: AvailabilityGarment[]): string {
  const count = (test: (garment: AvailabilityGarment) => boolean) => garments.filter(test).length;
  const inTheWash = count((garment) => garment.availability === "in the wash");
  const atTheTailor = count((garment) => garment.availability === "at the tailor");
  const stored = count((garment) => Boolean(garment.seasonally_stored_at));

  return [
    `${count(isWearableNow)} wearable now`,
    inTheWash ? `${inTheWash} in the wash` : null,
    atTheTailor ? `${atTheTailor} at the cleaner` : null,
    stored ? `${stored} out of rotation` : null
  ]
    .filter(Boolean)
    .join(" · ");
}
