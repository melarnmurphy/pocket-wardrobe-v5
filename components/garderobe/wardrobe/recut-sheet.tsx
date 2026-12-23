"use client";

import { useRouter } from "next/navigation";
import { BottomSheet } from "@/components/garderobe/bottom-sheet";
import { FieldError } from "@/components/garderobe/field";
import { PillButton } from "@/components/garderobe/pill-button";
import { PhotoField } from "@/components/wardrobe/file-field";
import type { WardrobeAction } from "@/components/wardrobe/types";
import { submitTo, toastResult, useWardrobeAction } from "@/components/wardrobe/use-wardrobe-action";

type RecutSheetProps = {
  open: boolean;
  garmentId: string;
  onClose: () => void;
  addImageAction: WardrobeAction;
};

/** Replaces the piece's photo with a clearer one. */
export function RecutSheet({ open, garmentId, onClose, addImageAction }: RecutSheetProps) {
  const router = useRouter();
  const { dispatch, isPending, error } = useWardrobeAction(addImageAction, (result) => {
    if (result.status !== "success") return;
    toastResult(result, "The new photo is saved.");
    onClose();
    router.refresh();
  });

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="replace the photo"
      description="A flat, evenly lit photo gives the cleanest outline."
    >
      <form onSubmit={submitTo(dispatch)} className="flex flex-col gap-s14">
        <input type="hidden" name="garment_id" value={garmentId} />
        <PhotoField label="new photo" hint="JPEG, PNG or WEBP. A large photo is made smaller for you." required />
        {error ? <FieldError>{error}</FieldError> : null}
        <PillButton type="submit" size="compact" pending={isPending} pendingLabel="uploading">
          use this photo
        </PillButton>
      </form>
    </BottomSheet>
  );
}
