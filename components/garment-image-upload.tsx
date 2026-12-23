"use client";

import { FieldError, PillButton } from "@/components/garderobe";
import { PhotoField } from "@/components/wardrobe/file-field";
import type { WardrobeAction } from "@/components/wardrobe/types";
import { submitTo, toastResult, useWardrobeAction } from "@/components/wardrobe/use-wardrobe-action";

/** Adds another photo to a piece. */
export function GarmentImageUpload({
  garmentId,
  action,
  onAdded,
  onErrorCode
}: {
  garmentId: string;
  action: WardrobeAction;
  onAdded?: () => void;
  /** Called when the file itself is the problem, so the caller can explain which files work. */
  onErrorCode?: (errorCode: "unsupported_format" | "too_large") => void;
}) {
  const { state, dispatch, isPending } = useWardrobeAction(action, (result) => {
    if (result.status === "success" || result.status === "partial") {
      toastResult(result, "The photo is added.");
      onAdded?.();
    } else if (result.errorCode === "unsupported_format" || result.errorCode === "too_large") {
      onErrorCode?.(result.errorCode);
    }
  });

  return (
    <form onSubmit={submitTo(dispatch)} className="flex flex-col gap-s14">
      <input type="hidden" name="garment_id" value={garmentId} />
      <PhotoField label="new photo" hint="JPEG, PNG or WEBP. A large photo is made smaller for you." required />
      {state.status === "error" ? <FieldError>{state.message}</FieldError> : null}
      <PillButton type="submit" size="compact" variant="neutral" pending={isPending} pendingLabel="adding">
        add this photo
      </PillButton>
    </form>
  );
}
