"use client";

import { useActionState, useRef, useState } from "react";
import { Dialog } from "@/components/garderobe/dialog";
import { Field } from "@/components/garderobe/field";
import type { AccountActionState } from "@/app/account/photos-actions";

type CloseAccountDialogProps = {
  open: boolean;
  onClose: () => void;
  liveListingCount: number;
  openThreadCount: number;
  action: (previousState: AccountActionState, formData: FormData) => Promise<AccountActionState>;
};

const idleState: AccountActionState = { status: "idle", message: null };

function consequenceLine(liveListingCount: number, openThreadCount: number) {
  const parts = [
    liveListingCount > 0
      ? `${liveListingCount} live listing${liveListingCount === 1 ? "" : "s"}`
      : null,
    openThreadCount > 0 ? `${openThreadCount} open thread${openThreadCount === 1 ? "" : "s"}` : null
  ].filter(Boolean);

  const consequence =
    parts.length > 0
      ? `You have ${parts.join(" and ")}. Closing withdraws every listing and ends every conversation.`
      : "You have no live listings or open threads.";

  return `This is permanent. Your wardrobe, photos, and history are gone. ${consequence}`;
}

/** MODALS.md §5, "close the account": destructive, irreversible, type-to-confirm. */
export function CloseAccountDialog({
  open,
  onClose,
  liveListingCount,
  openThreadCount,
  action
}: CloseAccountDialogProps) {
  const [state, formAction] = useActionState(action, idleState);
  const [confirmation, setConfirmation] = useState("");
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        title="close your account?"
        description={consequenceLine(liveListingCount, openThreadCount)}
        cancelLabel="cancel"
        confirmLabel="close account"
        confirmVariant="on-blush"
        confirmDisabled={confirmation.trim().toLowerCase() !== "close"}
        onConfirm={() => formRef.current?.requestSubmit()}
      >
        <Field
          label="type close to confirm"
          autoComplete="off"
          autoCapitalize="none"
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
          error={state.status === "error" ? state.message : null}
        />
      </Dialog>
      <form ref={formRef} action={formAction} className="hidden">
        <input type="hidden" name="confirmation" value={confirmation} />
      </form>
    </>
  );
}
