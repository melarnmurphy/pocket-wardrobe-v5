"use client";

import { useState } from "react";
import type { ActionResult } from "@/app/local/action-result";
import { Dialog } from "@/components/garderobe/dialog";
import { FieldError } from "@/components/garderobe/field";
import type { IdentityCheck } from "@/lib/backend/schemas";

const CONSEQUENCE: Record<IdentityCheck["status"], string> = {
  none: "",
  pending: "This ends the check, so you won't get a badge from it. To get one later, you would have your ID checked again.",
  verified: "The badge disappears for everyone straight away. To get it back, you would have your ID checked again.",
  failed: "This clears the result. To get a badge later, you would have your ID checked again."
};

type RemoveCheckDialogProps = {
  status: IdentityCheck["status"];
  removeAction: () => Promise<ActionResult>;
  onClose: () => void;
  onRemoved: () => void;
};

/** Removes the check. A refusal from the API is an ordinary answer, so its own words are shown here. */
export function RemoveCheckDialog({ status, removeAction, onClose, onRemoved }: RemoveCheckDialogProps) {
  const [isRemoving, setIsRemoving] = useState(false);
  const [refusal, setRefusal] = useState<{ message: string; isFinal: boolean } | null>(null);

  async function remove() {
    setIsRemoving(true);
    const result = await removeAction().catch(() => null);
    setIsRemoving(false);
    if (result?.status === "success") onRemoved();
    else {
      setRefusal({
        message: result?.message ?? "We could not reach the ID check just now. Try again shortly.",
        isFinal: result?.code === "conflict"
      });
    }
  }

  if (refusal?.isFinal) {
    return (
      <Dialog
        open
        onClose={onClose}
        title="this can't be removed yet"
        description={refusal.message}
        confirmLabel="ok"
        hideCancel
        onConfirm={onClose}
      />
    );
  }

  return (
    <Dialog
      open
      // Closing part-way would hide whether it worked.
      onClose={() => (isRemoving ? undefined : onClose())}
      title="remove your ID check?"
      description={CONSEQUENCE[status]}
      cancelLabel="keep it"
      confirmLabel="remove it"
      confirmPending={isRemoving}
      confirmPendingLabel="removing"
      onConfirm={remove}
    >
      {refusal ? <FieldError>{refusal.message}</FieldError> : null}
    </Dialog>
  );
}
