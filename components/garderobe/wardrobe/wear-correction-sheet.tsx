"use client";

import { useRouter } from "next/navigation";
import { BottomSheet } from "@/components/garderobe/bottom-sheet";
import { Field, FieldError } from "@/components/garderobe/field";
import { PillButton } from "@/components/garderobe/pill-button";
import type { WardrobeAction } from "@/components/wardrobe/types";
import { submitTo, toastResult, useWardrobeAction } from "@/components/wardrobe/use-wardrobe-action";
import type { WardrobeActionState } from "@/lib/domain/wardrobe/action-state";

type WearCorrectionSheetProps = {
  open: boolean;
  wearEventId: string;
  wornAt: string;
  occasion: string | null;
  onClose: () => void;
  updateAction: WardrobeAction;
  deleteAction: WardrobeAction;
};

/** Corrects or removes one logged wear. */
export function WearCorrectionSheet({
  open,
  wearEventId,
  wornAt,
  occasion,
  onClose,
  updateAction,
  deleteAction
}: WearCorrectionSheetProps) {
  const router = useRouter();
  const finish = (fallback: string) => (result: WardrobeActionState) => {
    if (result.status !== "success") return;
    toastResult(result, fallback);
    onClose();
    router.refresh();
  };
  const update = useWardrobeAction(updateAction, finish("The wear is corrected."));
  const removal = useWardrobeAction(deleteAction, finish("The wear is removed."));
  const error = update.error ?? removal.error;

  return (
    <BottomSheet open={open} onClose={onClose} title="this wear">
      <form onSubmit={submitTo(update.dispatch)} className="flex flex-col gap-s14">
        <input type="hidden" name="wear_event_id" value={wearEventId} />
        <Field label="worn on" type="date" name="worn_at" defaultValue={wornAt.slice(0, 10)} required />
        <Field label="occasion" name="occasion" defaultValue={occasion ?? ""} optional />
        {error ? <FieldError>{error}</FieldError> : null}
        <div className="flex gap-s8">
          <PillButton
            type="button"
            size="compact"
            variant="secondary"
            pending={removal.isPending}
            disabled={update.isPending}
            onClick={() => removal.run({ wear_event_id: wearEventId })}
          >
            remove it
          </PillButton>
          <PillButton
            type="submit"
            size="compact"
            pending={update.isPending}
            disabled={removal.isPending}
            pendingLabel="saving"
          >
            save
          </PillButton>
        </div>
      </form>
    </BottomSheet>
  );
}
