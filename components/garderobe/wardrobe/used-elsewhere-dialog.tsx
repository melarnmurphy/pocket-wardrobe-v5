"use client";

import { Dialog } from "@/components/garderobe/dialog";

type UsedElsewhereDialogProps = {
  open: boolean;
  activeOutfitCount: number;
  hasActiveListing: boolean;
  onClose: () => void;
  onArchiveInstead: () => void;
  pending?: boolean;
};

/** Explains why a piece cannot be deleted, and offers to archive it instead. */
export function UsedElsewhereDialog({
  open,
  activeOutfitCount,
  hasActiveListing,
  onClose,
  onArchiveInstead,
  pending = false
}: UsedElsewhereDialogProps) {
  const parts = [
    activeOutfitCount > 0 ? `${activeOutfitCount} saved look${activeOutfitCount === 1 ? "" : "s"}` : null,
    hasActiveListing ? "a live local listing" : null
  ].filter(Boolean);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="this piece is used elsewhere"
      description={`It's in ${parts.join(" and ")}. Archive it instead, and those stay whole.`}
      cancelLabel="cancel"
      confirmLabel="archive instead"
      confirmPending={pending}
      confirmPendingLabel="archiving"
      onConfirm={onArchiveInstead}
    />
  );
}
