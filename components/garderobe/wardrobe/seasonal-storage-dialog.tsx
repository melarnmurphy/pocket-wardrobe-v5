"use client";

import { Dialog } from "@/components/garderobe/dialog";

type SeasonalStorageDialogProps = {
  open: boolean;
  pieceName: string;
  onClose: () => void;
  onConfirm: () => void;
  pending?: boolean;
};

/** Asks before a piece is put away. The copy says what stays the same, because storing is easy to undo. */
export function SeasonalStorageDialog({ open, pieceName, onClose, onConfirm, pending = false }: SeasonalStorageDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`store ${pieceName} for the season?`}
      description="It stays in your wardrobe and still counts in your totals. It is only marked as put away, until you bring it back."
      cancelLabel="cancel"
      confirmLabel="store it"
      confirmPending={pending}
      confirmPendingLabel="storing"
      onConfirm={onConfirm}
    />
  );
}
