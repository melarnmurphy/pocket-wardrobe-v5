import type { NearbyListing } from "@/lib/backend/schemas";
import { unlockCountForCandidate } from "@/lib/domain/outfits/unlock";
import { listStyleRules } from "@/lib/domain/style-rules/service";
import { listWardrobeGarments } from "@/lib/domain/wardrobe/service";

/**
 * Puts the pieces that complete the most looks first. This is temporary: the
 * ranking belongs in the Python API once the wardrobe has moved there.
 */
export async function sortByFinishesALook(listings: NearbyListing[]): Promise<NearbyListing[]> {
  if (listings.length < 2) return listings;
  const [garments, styleRules] = await Promise.all([listWardrobeGarments(), listStyleRules()]);
  return listings
    .map((listing) => ({
      listing,
      looks: unlockCountForCandidate(garments, styleRules, {
        id: listing.piece_id ?? listing.id,
        title: listing.title,
        category: listing.category,
        subcategory: listing.subcategory,
        primary_colour_family: null
      })
    }))
    .sort((left, right) => right.looks - left.looks)
    .map((entry) => entry.listing);
}
