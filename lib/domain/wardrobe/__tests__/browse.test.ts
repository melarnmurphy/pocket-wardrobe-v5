import { describe, expect, it } from "vitest";
import {
  DEFAULT_WARDROBE_FILTERS,
  costPerWear,
  filterGarments,
  hasActiveFilters,
  sortGarments,
  summariseAvailability,
  type WardrobeFilters
} from "@/lib/domain/wardrobe/browse";
import { parseBrowseUrl, writeBrowseUrl } from "@/lib/domain/wardrobe/browse-url";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";
import { garmentRow } from "./helpers/fake-supabase";

const piece = (id: string, overrides: Record<string, unknown> = {}) =>
  garmentRow({ id, user_id: "user-1", title: id, ...overrides }) as unknown as GarmentListItem;
const ids = (garments: GarmentListItem[]) => garments.map((garment) => garment.id);

describe("costPerWear", () => {
  it.each([
    [{ cost_per_wear: 4, purchase_price: 100, wear_count: 10 }, 4],
    [{ cost_per_wear: null, purchase_price: 100, wear_count: 4 }, 25],
    [{ cost_per_wear: null, purchase_price: 100, wear_count: 0 }, 100],
    [{ cost_per_wear: null, purchase_price: null, wear_count: 4 }, null]
  ])("%j costs %s", (garment, expected) => expect(costPerWear(garment)).toBe(expected));
});

describe("filterGarments", () => {
  const garments = [
    piece("linen shirt", {
      category: "shirt",
      material: "linen",
      seasonality: ["summer"],
      primary_colour_family: "white",
      formality_level: "casual",
      favourite_score: 1
    }),
    piece("wool coat", { category: "coat", material: "wool", seasonality: ["winter"] }),
    piece("washed jeans", { category: "jeans", availability: "in the wash" }),
    piece("stored scarf", { category: "scarf", seasonally_stored_at: "2026-10-01T00:00:00Z" })
  ];
  const filter = (filters: Partial<WardrobeFilters>) =>
    ids(
      filterGarments(garments, { ...DEFAULT_WARDROBE_FILTERS, ...filters }, [
        { id: "work", garmentIds: ["wool coat"] }
      ])
    );

  it("shows only pieces that can be worn now by default", () => {
    expect(filter({})).toEqual(["linen shirt", "wool coat"]);
    expect(filter({ availability: "all" })).toHaveLength(4);
    expect(filter({ availability: "in the wash" })).toEqual(["washed jeans"]);
  });

  it.each<[Partial<WardrobeFilters>, string]>([
    [{ query: "  LINEN " }, "linen shirt"],
    [{ type: "coat" }, "wool coat"],
    [{ season: "winter" }, "wool coat"],
    [{ colour: "white" }, "linen shirt"],
    [{ fabric: "wool" }, "wool coat"],
    [{ occasion: "casual" }, "linen shirt"],
    [{ favouritesOnly: true }, "linen shirt"],
    [{ collection: "work" }, "wool coat"]
  ])("%j matches %s", (filters, expected) => expect(filter(filters)).toEqual([expected]));

  it("counts a filter as active only when it differs from the default", () => {
    expect(hasActiveFilters({ ...DEFAULT_WARDROBE_FILTERS, query: "  " })).toBe(false);
    expect(hasActiveFilters({ ...DEFAULT_WARDROBE_FILTERS, availability: "all" })).toBe(true);
  });
});

describe("sortGarments", () => {
  const garments = [
    piece("old", { created_at: "2026-01-01T00:00:00Z", wear_count: 10, purchase_price: 100 }),
    piece("new", { created_at: "2026-03-01T00:00:00Z", wear_count: 1, purchase_price: 50 }),
    piece("unpriced", { created_at: "2026-02-01T00:00:00Z", wear_count: 1 })
  ];

  it.each([
    ["newest", ["new", "unpriced", "old"]],
    ["least_worn", ["new", "unpriced", "old"]],
    ["most_worn", ["old", "new", "unpriced"]],
    ["cost_asc", ["old", "new", "unpriced"]],
    ["cost_desc", ["new", "old", "unpriced"]],
    ["price_desc", ["old", "new", "unpriced"]],
    ["neglected", ["new", "old", "unpriced"]]
  ])("%s", (sortBy, expected) => {
    expect(ids(sortGarments(garments, sortBy))).toEqual(expected);
    expect(ids(garments)).toEqual(["old", "new", "unpriced"]);
  });
});

it("summarises availability and leaves out empty groups", () => {
  expect(summariseAvailability([piece("a")])).toBe("1 wearable now");
  expect(
    summariseAvailability([
      piece("a", { availability: "in the wash" }),
      piece("b", { availability: "at the tailor" }),
      piece("c", { seasonally_stored_at: "2026-10-01T00:00:00Z" })
    ])
  ).toBe("0 wearable now · 1 in the wash · 1 at the cleaner · 1 out of rotation");
});

describe("the browse address", () => {
  it("round-trips a view and keeps parameters it does not own", () => {
    const query = "q=linen&type=shirt&fav=1&sort=least_worn&ref=email";
    const view = parseBrowseUrl(new URLSearchParams(query));

    expect(view).toMatchObject({ query: "linen", type: "shirt", favouritesOnly: true, sortBy: "least_worn" });
    expect(Object.fromEntries(new URLSearchParams(writeBrowseUrl("ref=email", view)))).toEqual(
      Object.fromEntries(new URLSearchParams(query))
    );
  });

  it("leaves defaults out", () => {
    expect(writeBrowseUrl("q=old&create=1&source=photo", parseBrowseUrl(new URLSearchParams()))).toBe("");
  });
});
