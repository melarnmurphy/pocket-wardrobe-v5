"use client";

import { Dialog } from "@/components/garderobe/dialog";

type SafetyBriefDialogProps = {
  open: boolean;
  onAcknowledge: () => void;
};

/** Shown once. It informs rather than asks, so closing it counts as reading it. */
export function SafetyBriefDialog({ open, onAcknowledge }: SafetyBriefDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onAcknowledge}
      title="before you meet up"
      confirmLabel="got it"
      hideCancel
      onConfirm={onAcknowledge}
    >
      <SafetyPoints />
    </Dialog>
  );
}

/** The same advice wherever a meeting is planned. */
export function SafetyPoints() {
  return (
    <ul className="flex list-disc flex-col gap-s8 pl-s20 text-body text-slate">
      <li>Meet in a busy public place, in daylight. A library, a café or a shopping centre works well.</li>
      <li>Look the piece over before any money changes hands.</li>
      <li>Pay each other directly, with cash or PayID. Garderobe never handles the money.</li>
      <li>Keep your address to yourself, and tell a friend where you are going.</li>
    </ul>
  );
}
