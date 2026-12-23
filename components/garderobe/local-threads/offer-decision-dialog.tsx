"use client";

import { Dialog } from "@/components/garderobe/dialog";
import { formatAud } from "@/components/garderobe/format";

type OfferDecisionDialogProps = {
  open: boolean;
  variant: "decline" | "withdraw";
  counterpartName: string;
  offerCents: number;
  onConfirm: () => void;
  onClose: () => void;
};

/** One dialog for both ways an offer ends without a sale. */
export function OfferDecisionDialog({ open, variant, counterpartName, offerCents, onConfirm, onClose }: OfferDecisionDialogProps) {
  const amount = formatAud(offerCents);
  const declining = variant === "decline";

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={declining ? "decline this offer?" : "withdraw your offer?"}
      description={
        declining
          ? `This closes ${counterpartName}'s offer of ${amount}. They can still send another one.`
          : `This removes your offer of ${amount} to ${counterpartName}. You can offer again at any time.`
      }
      cancelLabel="keep it open"
      confirmLabel={declining ? "decline" : "withdraw"}
      onConfirm={onConfirm}
    />
  );
}
