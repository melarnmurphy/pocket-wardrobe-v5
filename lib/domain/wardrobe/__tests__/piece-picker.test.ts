import { describe, expect, it } from "vitest";
import {
  DEFAULT_PIECE_PICKER_FILTERS,
  distinctValues,
  filterPickerPieces
} from "@/lib/domain/wardrobe/piece-picker";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";

const piece = (overrides: Partial<GarmentListItem>) =>
  ({
    id: overrides.title,
    category: "shirt",
    seasonality: [],
    availability: "wearable",
    ...overrides
  }) as GarmentListItem;

const pieces = [
  piece({ title: "Navy shirt", primary_colour_family: "blue", favourite_score: 1 }),
  piece({ title: "Linen shirt", availability: "in the wash" }),
  piece({ title: "Loafers", category: "shoes" })
];
const titles = (filters: Partial<typeof DEFAULT_PIECE_PICKER_FILTERS>) =>
  filterPickerPieces(pieces, { ...DEFAULT_PIECE_PICKER_FILTERS, ...filters }).map((item) => item.title);

describe("filterPickerPieces", () => {
  it("keeps a piece that is in the wash today", () => {
    expect(titles({})).toHaveLength(3);
  });

  it("combines the search with the filters", () => {
    expect(titles({ query: " shirt " })).toEqual(["Navy shirt", "Linen shirt"]);
    expect(titles({ query: "shirt", colour: "blue" })).toEqual(["Navy shirt"]);
    expect(titles({ type: "shoes" })).toEqual(["Loafers"]);
    expect(titles({ favouritesOnly: true })).toEqual(["Navy shirt"]);
  });
});

describe("distinctValues", () => {
  it("sorts the values and drops blanks and repeats", () => {
    expect(distinctValues(["shoes", null, "", "coat", "shoes"])).toEqual(["coat", "shoes"]);
  });
});
