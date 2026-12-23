"use client";

import type { NearbyResult } from "@/lib/backend/schemas";
import { showMoreNearbyAction } from "../actions";
import { useMorePages } from "../use-more-pages";
import { toNearbyQuery, type NearbyFilters } from "./filters";

/** The rest of a nearby search, a page at a time. */
export function useMoreListings(result: NearbyResult, filters: NearbyFilters) {
  return useMorePages(
    JSON.stringify(["nearby", filters, result.radius_km, result.total, result.listings.map(({ id }) => id)]),
    { listings: result.listings, nextOffset: result.next_offset },
    (offset) => showMoreNearbyAction(toNearbyQuery(filters, result.radius_km, offset))
  );
}
