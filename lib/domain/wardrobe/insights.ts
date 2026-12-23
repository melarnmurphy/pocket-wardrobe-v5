import type { GarmentListItem } from "@/lib/domain/wardrobe/service";

export type WardrobeInsights = {
  pieceCount: number;
  wearCount: number;
  unworn: GarmentListItem[];
  /** Null until something has been worn. */
  mostWorn: GarmentListItem | null;
  /** The priced piece that has cost the most for each time it was worn. */
  dearestPerWear: (GarmentListItem & { cost_per_wear: number }) | null;
  /** What was paid in Australian dollars. Prices in other currencies are left out of the sum. */
  paidInAud: number;
};

export function readWardrobeInsights(garments: GarmentListItem[]): WardrobeInsights {
  const insights: WardrobeInsights = {
    pieceCount: garments.length,
    wearCount: 0,
    unworn: [],
    mostWorn: null,
    dearestPerWear: null,
    paidInAud: 0
  };

  for (const garment of garments) {
    insights.wearCount += garment.wear_count;

    if (garment.wear_count === 0) {
      insights.unworn.push(garment);
    } else if (garment.wear_count > (insights.mostWorn?.wear_count ?? 0)) {
      insights.mostWorn = garment;
    }

    if (
      garment.purchase_price != null &&
      garment.cost_per_wear != null &&
      garment.cost_per_wear > (insights.dearestPerWear?.cost_per_wear ?? 0)
    ) {
      insights.dearestPerWear = { ...garment, cost_per_wear: garment.cost_per_wear };
    }

    if (!garment.purchase_currency || garment.purchase_currency === "AUD") {
      insights.paidInAud += garment.purchase_price ?? 0;
    }
  }

  return insights;
}

/** What to call a piece that may have no name. */
export function pieceName(garment: { title?: string | null; category: string }): string {
  return (garment.title?.trim() || garment.category).toLowerCase();
}
