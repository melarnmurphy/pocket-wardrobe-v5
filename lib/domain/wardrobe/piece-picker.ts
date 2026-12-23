import { DEFAULT_WARDROBE_FILTERS, filterGarments } from "@/lib/domain/wardrobe/browse";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";

export type PiecePickerFilters = {
  query: string;
  type: string;
  colour: string;
  favouritesOnly: boolean;
};

export const DEFAULT_PIECE_PICKER_FILTERS: PiecePickerFilters = {
  query: "",
  type: "all",
  colour: "all",
  favouritesOnly: false
};

/** Picking for a later day shows every piece, because one in the wash now can be clean by then. */
export function filterPickerPieces(
  garments: GarmentListItem[],
  filters: PiecePickerFilters
): GarmentListItem[] {
  return filterGarments(garments, { ...DEFAULT_WARDROBE_FILTERS, ...filters, availability: "all" }, []);
}

/** The values in use for one field, sorted, with blanks left out. */
export function distinctValues(values: Array<string | null | undefined>): string[] {
  return Array.from(new Set(values.filter((value): value is string => Boolean(value)))).sort();
}
