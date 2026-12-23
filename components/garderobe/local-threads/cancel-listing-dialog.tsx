"use client";

import { Dialog } from "@/components/garderobe/dialog";

type CancelListingDialogProps = {
  open: boolean;
  /** How many conversations about the listing are still open. */
  openThreads: number;
  hasHandover: boolean;
  pending?: boolean;
  onConfirm: () => void;
  onClose: () => void;
};

/** Says what else ends when a listing comes down. */
export function CancelListingDialog({ open, openThreads, hasHandover, pending, onConfirm, onClose }: CancelListingDialogProps) {
  const consequence = hasHandover
    ? "The handover you arranged is cancelled, and every conversation about this piece closes."
    : openThreads === 1
      ? "The open conversation about this piece closes, with any offer in it."
      : openThreads > 1
        ? `The ${openThreads} open conversations about this piece close, with any offers in them.`
        : "Nobody nearby will see it any more.";

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="take this listing down?"
      description={`${consequence} The piece stays in your wardrobe, and you can list it again.`}
      cancelLabel="keep it up"
      confirmLabel="take it down"
      confirmPending={pending ?? false}
      confirmPendingLabel="taking down"
      onConfirm={onConfirm}
    />
  );
}
