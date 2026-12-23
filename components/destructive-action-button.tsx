"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { Trash2 } from "lucide-react";
import { PillButton } from "@/components/garderobe";

const CONFIRM_WINDOW_MS = 2200;

/** A delete button that asks for a second press, then goes back to its first label. */
export function DestructiveActionButton({
  idleLabel,
  pendingLabel,
  confirmLabel = "confirm delete",
  buttonType = "submit",
  onConfirm
}: {
  idleLabel: string;
  pendingLabel: string;
  confirmLabel?: string;
  buttonType?: "submit" | "button";
  onConfirm?: () => void;
}) {
  const { pending } = useFormStatus();
  const [isConfirming, setIsConfirming] = useState(false);

  useEffect(() => {
    if (!isConfirming) return;
    const timeoutId = window.setTimeout(() => setIsConfirming(false), CONFIRM_WINDOW_MS);
    return () => window.clearTimeout(timeoutId);
  }, [isConfirming]);

  return (
    <span className="inline-flex">
      <PillButton
        type={buttonType}
        size="compact"
        fullWidth={false}
        variant={isConfirming ? "primary" : "secondary"}
        // The button can sit on a photo, so it needs its own ground.
        className={isConfirming ? "" : "bg-cream!"}
        pending={pending}
        pendingLabel={pendingLabel}
        onClick={(event) => {
          if (!isConfirming) {
            event.preventDefault();
            setIsConfirming(true);
            return;
          }

          if (onConfirm) {
            event.preventDefault();
            onConfirm();
          }

          setIsConfirming(false);
        }}
      >
        <Trash2 size={14} strokeWidth={1.5} aria-hidden="true" />
        {isConfirming ? confirmLabel : idleLabel}
      </PillButton>
      <span role="status" className="sr-only">
        {isConfirming ? `Press again to ${confirmLabel}` : ""}
      </span>
    </span>
  );
}
