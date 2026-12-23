import type { ListingStatus, MyListingsQuery } from "@/lib/backend/schemas";

/** The seller's words for the states a listing can be in. */
const SHELVES = {
  live: ["live"],
  held: ["reserved", "handover arranged"],
  sold: ["sold"],
  "taken down": ["withdrawn", "expired"]
} as const satisfies Record<string, ListingStatus[]>;

export type Shelf = "all" | keyof typeof SHELVES;
export const SHELF_VALUES: Shelf[] = ["all", "live", "held", "sold", "taken down"];

/** Reads the page address, where anything unknown shows every listing. */
export function readShelf(value: string | string[] | undefined): Shelf {
  return SHELF_VALUES.find((shelf) => shelf === value) ?? "all";
}

export function shelfOf(status: ListingStatus): Shelf {
  return SHELF_VALUES.find((shelf) => shelf !== "all" && (SHELVES[shelf] as readonly string[]).includes(status)) ?? "all";
}

export function toMineQuery(shelf: Shelf, offset = 0): MyListingsQuery {
  return { status: shelf === "all" ? undefined : [...SHELVES[shelf]], offset: offset || undefined };
}
