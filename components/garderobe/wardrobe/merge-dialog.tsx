"use client";

import { Dialog } from "@/components/garderobe/dialog";

type MergeDialogProps = {
  open: boolean;
  sourceTitle: string;
  targetTitle: string;
  onClose: () => void;
  onConfirm: () => void;
  pending?: boolean;
};

/** Asks before two records of one piece become one. */
export function MergeDialog({ open, sourceTitle, targetTitle, onClose, onConfirm, pending = false }: MergeDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="merge these two?"
      description={`The wears of ${sourceTitle} move onto ${targetTitle}, and ${sourceTitle} goes. This cannot be undone.`}
      confirmLabel="merge"
      confirmPending={pending}
      confirmPendingLabel="merging"
      onConfirm={onConfirm}
    />
  );
}
