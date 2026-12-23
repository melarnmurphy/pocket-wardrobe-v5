"use client";

import { Dialog } from "@/components/garderobe/dialog";

type AgeCheckDialogProps = {
  open: boolean;
  /** The answer is being saved. */
  saving?: boolean;
  onConfirmAdult: () => void;
  onDeclineUnderage: () => void;
  onClose: () => void;
};

/** Accounts open at 16. Buying and selling in person is for people who are 18 or over. */
export function AgeCheckDialog({ open, saving = false, onConfirmAdult, onDeclineUnderage, onClose }: AgeCheckDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      onCancel={onDeclineUnderage}
      title="confirm you're 18 or over"
      description="Buying and selling nearby means meeting someone you do not know, so it is for adults only."
      cancelLabel="I'm under 18"
      confirmLabel="I'm 18 or over"
      confirmPending={saving}
      confirmPendingLabel="saving"
      onConfirm={onConfirmAdult}
    />
  );
}

type AgeBlockedDialogProps = {
  open: boolean;
  /** The API's own reason, which replaces the usual explanation. */
  reason?: string | null;
  onDismiss: () => void;
};

/** Says what still works, as well as what does not. */
export function AgeBlockedDialog({ open, reason, onDismiss }: AgeBlockedDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onDismiss}
      title="selling and messaging need an adult"
      description={
        reason ||
        "You can still look through everything nearby. Listing a piece or messaging a seller stays off until you're 18. If you answered by mistake, you can change it in your account."
      }
      confirmLabel="ok"
      hideCancel
      onConfirm={onDismiss}
    />
  );
}
