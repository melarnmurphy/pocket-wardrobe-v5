"use client";

import { Dialog } from "@/components/garderobe/dialog";

type ReleaseDialogProps = {
  open: boolean;
  myRole: "buyer" | "seller";
  counterpartName: string;
  pending?: boolean;
  onConfirm: () => void;
  onClose: () => void;
};

/** Ends a reservation, and names what that means for each person. */
export function ReleaseDialog({ open, myRole, counterpartName, pending = false, onConfirm, onClose }: ReleaseDialogProps) {
  const selling = myRole === "seller";
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={selling ? "release this piece?" : "let this piece go?"}
      description={
        selling
          ? `It stops being held for ${counterpartName} and goes back on sale nearby. The offer you accepted ends, and this conversation stays open.`
          : `It stops being held for you, so somebody else can buy it. Your accepted offer ends, and ${counterpartName} will see that you let it go.`
      }
      cancelLabel="keep it held"
      confirmLabel={selling ? "release it" : "let it go"}
      confirmPending={pending}
      confirmPendingLabel="releasing"
      onConfirm={onConfirm}
    />
  );
}
