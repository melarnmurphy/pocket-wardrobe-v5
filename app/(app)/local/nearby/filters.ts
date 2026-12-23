import type { Route } from "next";
import { NEARBY_SORT_VALUES, type NearbyQuery, type NearbySort } from "@/lib/backend/schemas";

export const RADIUS_VALUES = [5, 15, 30, 100] as const;

/** "finishes a look" is ranked by this app until the wardrobe moves to the API. */
export const SORT_VALUES = [...NEARBY_SORT_VALUES, "finishes a look"] as const;
export type SortChoice = (typeof SORT_VALUES)[number];

export const CATEGORY_VALUES = ["tops", "bottoms", "dresses", "outerwear", "shoes", "bags", "accessories"] as const;

export type NearbyFilters = {
  /** Null until the person picks one here, when their saved distance applies. */
  radiusKm: number | null;
  suburb: string | null;
  sort: SortChoice;
  category: string | null;
  size: string | null;
  maxPriceCents: number | null;
};

export const NO_FILTERS: NearbyFilters = {
  radiusKm: null,
  suburb: null,
  sort: "closest",
  category: null,
  size: null,
  maxPriceCents: null
};

type SearchParams = Record<string, string | string[] | undefined>;

function text(value: string | string[] | undefined, maximum: number): string | null {
  const first = (Array.isArray(value) ? value[0] : value)?.trim();
  return first ? first.slice(0, maximum) : null;
}

/** Reads the page address. Anything unreadable is dropped, so an old link still opens. */
export function readFilters(params: SearchParams): NearbyFilters {
  const radius = Number(text(params.radius, 4));
  const sort = text(params.sort, 40);
  const maxDollars = text(params.max, 12);
  const maxCents = maxDollars && /^\d+(\.\d{1,2})?$/.test(maxDollars) ? Math.round(Number(maxDollars) * 100) : null;

  return {
    radiusKm: RADIUS_VALUES.find((value) => value === radius) ?? null,
    suburb: text(params.suburb, 120),
    sort: SORT_VALUES.find((value) => value === sort) ?? "closest",
    category: text(params.category, 80),
    size: text(params.size, 40),
    maxPriceCents: maxCents
  };
}

/** Writes the page address, leaving out whatever is at its default. */
export function nearbyHref(filters: NearbyFilters): Route {
  const params = new URLSearchParams();
  if (filters.radiusKm !== null) params.set("radius", String(filters.radiusKm));
  if (filters.suburb) params.set("suburb", filters.suburb.toLowerCase());
  if (filters.sort !== "closest") params.set("sort", filters.sort);
  if (filters.category) params.set("category", filters.category);
  if (filters.size) params.set("size", filters.size);
  if (filters.maxPriceCents !== null) params.set("max", String(filters.maxPriceCents / 100));
  const query = params.toString();
  return (query ? `/local/nearby?${query}` : "/local/nearby") as Route;
}

/** How many of the closest pieces "finishes a look" compares, which is the most the API sends at once. */
export const LOOK_LIMIT = 200;

export function toNearbyQuery(filters: NearbyFilters, savedRadiusKm: number, offset = 0): NearbyQuery {
  const sort: NearbySort = filters.sort === "finishes a look" ? "closest" : filters.sort;
  return {
    radius_km: filters.radiusKm ?? savedRadiusKm,
    suburb: filters.suburb ?? undefined,
    sort,
    category: filters.category ?? undefined,
    size: filters.size ?? undefined,
    max_price_cents: filters.maxPriceCents ?? undefined,
    ...(filters.sort === "finishes a look" ? { limit: LOOK_LIMIT } : { offset: offset || undefined })
  };
}

/** The next distance up, or null at the widest. */
export function widerRadius(radiusKm: number): number | null {
  return RADIUS_VALUES.find((value) => value > radiusKm) ?? null;
}

export function sameSuburb(left: string, right: string): boolean {
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}
