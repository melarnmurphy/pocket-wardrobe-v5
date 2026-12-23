import type { OutfitWithItems } from "@/lib/domain/outfits";

const RECENT_DAYS = 7;

/** The pieces in looks saved during the last week, which today's look should not repeat. */
export function recentOutfitGarmentIds(outfits: OutfitWithItems[], nowMs: number): string[] {
  const since = nowMs - RECENT_DAYS * 24 * 60 * 60 * 1000;

  return outfits.flatMap((outfit) => {
    const created = outfit.created_at ? Date.parse(outfit.created_at) : 0;
    return Number.isNaN(created) || created < since
      ? []
      : outfit.items.map((item) => item.garment_id);
  });
}
