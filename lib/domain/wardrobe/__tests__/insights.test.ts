import { describe, expect, it } from "vitest";
import { pieceName, readWardrobeInsights } from "@/lib/domain/wardrobe/insights";
import { formatPrice } from "@/lib/ui/format-price";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";

const piece = (overrides: Partial<GarmentListItem>) =>
  ({ title: null, category: "shirt", wear_count: 0, ...overrides }) as GarmentListItem;

describe("readWardrobeInsights", () => {
  it("counts wears and finds the pieces worth mentioning", () => {
    const insights = readWardrobeInsights([
      piece({ title: "Coat", wear_count: 2, purchase_price: 400, purchase_currency: "AUD", cost_per_wear: 200 }),
      piece({ title: "Tee", wear_count: 9, purchase_price: 45, cost_per_wear: 5 }),
      piece({ title: "Boots", purchase_price: 300, purchase_currency: "USD" })
    ]);

    expect(insights).toMatchObject({ pieceCount: 3, wearCount: 11, paidInAud: 445 });
    expect(insights.mostWorn?.title).toBe("Tee");
    expect(insights.dearestPerWear?.title).toBe("Coat");
    expect(insights.unworn.map((item) => item.title)).toEqual(["Boots"]);
  });

  it("names no favourite when nothing has been worn", () => {
    expect(readWardrobeInsights([piece({})])).toMatchObject({ mostWorn: null, dearestPerWear: null });
  });
});

describe("formatPrice", () => {
  it("writes Australian dollars as A$ and names another currency", () => {
    expect(formatPrice(95)).toBe("A$95");
    expect(formatPrice(95.5, "AUD")).toBe("A$95.50");
    expect(formatPrice(300, "USD")).toBe("USD 300.00");
  });
});

describe("pieceName", () => {
  it("falls back to the category", () => {
    expect(pieceName({ title: "  ", category: "coat" })).toBe("coat");
  });
});
