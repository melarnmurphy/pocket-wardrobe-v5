"use client";

import { Dialog } from "@/components/garderobe/dialog";

type BlockUserDialogProps = {
  open: boolean;
  counterpartName: string;
  pending?: boolean;
  onConfirm: () => void;
  onClose: () => void;
};

/** Blocking works both ways at once. Nobody is told, so it is safe to use. */
export function BlockUserDialog({ open, counterpartName, pending, onConfirm, onClose }: BlockUserDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`block ${counterpartName}?`}
      description="This closes your conversations and cancels any handover between you. You will no longer see each other's listings, and they will not be told. You can undo this in your account."
      confirmLabel="block"
      confirmPending={pending ?? false}
      confirmPendingLabel="blocking"
      onConfirm={onConfirm}
    />
  );
}
