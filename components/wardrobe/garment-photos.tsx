"use client";

import Image from "next/image";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { CutoutTile, PillButton } from "@/components/garderobe";
import { UploadFailedDialog } from "@/components/garderobe/wardrobe/upload-failed-dialog";
import { GarmentImageUpload } from "@/components/garment-image-upload";
import type { WardrobeAction } from "@/components/wardrobe/types";
import { toastResult, useWardrobeAction } from "@/components/wardrobe/use-wardrobe-action";
import { pieceName } from "@/lib/domain/wardrobe/insights";
import { isCentredCategory } from "@/lib/domain/wardrobe/piece";
import type { GarmentDetail, GarmentListItem } from "@/lib/domain/wardrobe/service";

type Photo = Pick<GarmentDetail["images"][number], "id" | "image_type" | "preview_url">;

/** The piece's main photo beside its facts, with its other photos under both. */
export function GarmentPhotos({
  garment,
  images,
  addAction,
  setMainAction,
  children
}: {
  garment: GarmentListItem;
  /** Null until the piece's photos have loaded. */
  images: GarmentDetail["images"] | null;
  addAction: WardrobeAction;
  setMainAction: WardrobeAction;
  /** The facts beside the photo. */
  children: ReactNode;
}) {
  const [viewedId, setViewedId] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(!garment.preview_url);
  const [uploadError, setUploadError] = useState<"unsupported_format" | "too_large" | null>(null);
  const setMain = useWardrobeAction(setMainAction, (result) =>
    toastResult(result, "That is now the main photo.")
  );
  const name = pieceName(garment);

  // The main photo is known at once and always comes first, so the row only grows to the right.
  const main: Photo | null = garment.preview_url
    ? (images?.find((image) => image.preview_url === garment.preview_url) ?? {
        id: "main",
        image_type: "original",
        preview_url: garment.preview_url
      })
    : null;
  const photos = [...(main ? [main] : []), ...(images ?? []).filter((image) => image.id !== main?.id)];
  const viewed = photos.find((photo) => photo.id === viewedId) ?? main;

  useEffect(() => setViewedId(null), [garment.preview_url]);

  return (
    <div>
      <div className="grid grid-cols-2 gap-s20">
        <CutoutTile
          src={viewed?.preview_url ?? null}
          alt={name}
          centre={isCentredCategory(garment.category)}
          sizes="200px"
        />
        <div className="flex min-w-0 flex-col justify-end gap-s14">{children}</div>
      </div>

      <div className="flex h-[78px] gap-s8 overflow-x-auto pt-s8">
        {photos.map((photo) => (
          <button
            key={photo.id}
            type="button"
            aria-label={`view the ${photo.image_type} photo`}
            aria-pressed={photo.id === viewed?.id}
            onClick={() => setViewedId(photo.id)}
            className={`relative w-[55px] shrink-0 overflow-hidden rounded-tile border bg-paper ${photo.id === viewed?.id ? "border-ink" : "border-transparent hover:border-line-control"}`}
          >
            {photo.preview_url ? (
              <Image src={photo.preview_url} alt="" fill unoptimized sizes="55px" className="object-contain" />
            ) : null}
          </button>
        ))}
      </div>

      <div className="flex gap-s8 pt-s14">
        <PillButton
          type="button"
          size="compact"
          variant="secondary"
          className="px-3!"
          disabled={!viewed || viewed.id === main?.id}
          pending={setMain.isPending}
          onClick={() => viewed && setMain.run({ garment_id: garment.id as string, image_id: viewed.id })}
        >
          make main
        </PillButton>
        <PillButton
          type="button"
          size="compact"
          variant="secondary"
          className="px-3!"
          aria-expanded={isAdding}
          onClick={() => setIsAdding((current) => !current)}
        >
          {isAdding ? "not now" : "add a photo"}
        </PillButton>
      </div>

      {isAdding ? (
        <div className="pt-s20">
          <GarmentImageUpload
            garmentId={garment.id as string}
            action={addAction}
            onAdded={() => setIsAdding(false)}
            onErrorCode={setUploadError}
          />
        </div>
      ) : null}

      <UploadFailedDialog
        open={uploadError !== null}
        errorCode={uploadError ?? "too_large"}
        onClose={() => setUploadError(null)}
        onRetry={() => setUploadError(null)}
      />
    </div>
  );
}
