"use client";

import { Dialog } from "@/components/garderobe/dialog";

type NotificationPermissionDialogProps = {
  open: boolean;
  onTurnOn: () => void;
  onNotNow: () => void;
};

/** Asks once, after the first wear is logged, whether reminders would help. */
export function NotificationPermissionDialog({ open, onTurnOn, onNotNow }: NotificationPermissionDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onNotNow}
      title="a nudge to wear it again?"
      description="Garderobe can remind you about pieces you have not worn for a while. Your browser asks next, and you can change your mind in its settings."
      cancelLabel="not now"
      confirmLabel="turn on"
      onConfirm={onTurnOn}
    />
  );
}
