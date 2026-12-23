"use client";

import { BottomSheet } from "@/components/garderobe/bottom-sheet";
import { Field } from "@/components/garderobe/field";
import { PillButton } from "@/components/garderobe/pill-button";
import type { WardrobeAction } from "@/components/wardrobe/types";
import { submitTo, toastResult, useWardrobeAction } from "@/components/wardrobe/use-wardrobe-action";

type NewCollectionSheetProps = {
  open: boolean;
  garmentIds: string[];
  onClose: () => void;
  createAction: WardrobeAction;
};

/** Names a new collection for the chosen pieces. */
export function NewCollectionSheet({ open, garmentIds, onClose, createAction }: NewCollectionSheetProps) {
  const { dispatch, isPending, error } = useWardrobeAction(createAction, (result) => {
    if (result.status !== "success") return;
    toastResult(result, "The collection is ready.");
    onClose();
  });
  const count = garmentIds.length;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="new collection"
      description={`It starts with ${count === 1 ? "the piece" : `the ${count} pieces`} you chose.`}
    >
      <form onSubmit={submitTo(dispatch)} className="flex flex-col gap-s14">
        {garmentIds.map((id) => (
          <input key={id} type="hidden" name="garment_id" value={id} />
        ))}
        <Field label="name" name="name" placeholder="Weekend away" required error={error} />
        <PillButton type="submit" size="compact" pending={isPending} pendingLabel="creating">
          create it
        </PillButton>
      </form>
    </BottomSheet>
  );
}
