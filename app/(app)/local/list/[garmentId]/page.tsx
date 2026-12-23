import type { Metadata } from "next";
import { z } from "zod";
import { PageHeader } from "@/components/garderobe";
import { PageFrame } from "@/components/garderobe/templates";
import { toSafetyRecord } from "@/components/garderobe/local-threads/person";
import { SuburbPicker } from "@/components/garderobe/local-threads/suburb-picker";
import { BackendError } from "@/lib/backend/errors";
import { getOrCreateProfile } from "@/lib/domain/profile/service";
import { getGarmentById, type GarmentDetail } from "@/lib/domain/wardrobe/service";
import { describeLoadFailure } from "../../load-failure";
import { ListingForm } from "./listing-form";
import type { WardrobePhoto } from "./use-listing-photos";

export const metadata: Metadata = { title: "Sell it nearby · Garderobe" };

/** The piece's photos, with cut-outs first. A thumbnail repeats another photo at a smaller size. */
function listingPhotos(images: GarmentDetail["images"]): WardrobePhoto[] {
  const usable = images.filter((image) => image.image_type !== "thumbnail");
  return [...usable]
    .sort((left, right) => Number(right.image_type === "cutout") - Number(left.image_type === "cutout"))
    .flatMap((image) =>
      image.preview_url
        ? [{ path: image.storage_path, url: image.preview_url, needsCopy: image.image_type !== "cutout" }]
        : []
    );
}

/** Puts one piece from the wardrobe up for sale nearby. */
export default async function SellPage({ params }: { params: Promise<{ garmentId: string }> }) {
  const { garmentId } = await params;

  try {
    const known = z.string().uuid().safeParse(garmentId).success;
    const [garment, profile] = await Promise.all([known ? getGarmentById(garmentId) : null, getOrCreateProfile()]);
    if (!garment) throw new BackendError("not_found", "That piece could not be found.");

    const name = (garment.title || garment.category).toLowerCase();

    if (!profile.suburb || profile.suburb_lat === null) {
      return (
        <PageFrame width="reading">
          <PageHeader
            back={{ href: `/wardrobe/${garmentId}`, label: name }}
            title="sell it nearby"
            summary="First, choose your suburb, so that people close by can find the piece. Buyers see the suburb and never your address."
          />
          <div className="pt-s32">
            <SuburbPicker />
          </div>
        </PageFrame>
      );
    }

    return (
      <ListingForm
        piece={{
          id: garmentId,
          name,
          size: garment.size ?? null,
          wearCount: garment.wear_count
        }}
        suburb={profile.suburb}
        photos={listingPhotos(garment.images)}
        safety={toSafetyRecord(profile)}
      />
    );
  } catch (error) {
    return describeLoadFailure(error, {
      next: `/local/list/${garmentId}`,
      signedOutTitle: "sign in to sell a piece",
      what: "this piece",
      goneTitle: "that piece is not in your wardrobe",
      goneDescription: "It may have been let go already. Everything else is where you left it."
    });
  }
}
