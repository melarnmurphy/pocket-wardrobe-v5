"use client";

import { FieldError, PillButton } from "@/components/garderobe";
import { IdentityFields, PurchaseFields, WearingFields } from "@/components/wardrobe/garment-fields";
import type { WardrobeAction } from "@/components/wardrobe/types";
import { submitTo, toastResult, useWardrobeAction } from "@/components/wardrobe/use-wardrobe-action";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";

/**
 * Edits everything about a piece at once. Every field is always sent, because the save
 * clears a field that arrives empty and always replaces the seasons.
 */
export function GarmentEditForm({ garment, action }: { garment: GarmentListItem; action: WardrobeAction }) {
  const { dispatch, isPending, error } = useWardrobeAction(action, (result) => {
    if (result.status === "success") toastResult(result, "Your changes are saved.");
  });

  return (
    <form onSubmit={submitTo(dispatch)} className="flex flex-col gap-s20">
      <input type="hidden" name="garment_id" value={garment.id} />
      <IdentityFields defaults={garment} />
      <WearingFields defaults={garment} />
      <PurchaseFields defaults={garment} />
      {error ? <FieldError>{error}</FieldError> : null}
      <PillButton type="submit" size="compact" pending={isPending} pendingLabel="saving">
        save changes
      </PillButton>
    </form>
  );
}
