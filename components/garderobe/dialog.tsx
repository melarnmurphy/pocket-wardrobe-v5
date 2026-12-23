"use client";

import type { ReactNode } from "react";
import { useId } from "react";
import { ModalBase } from "./modal-base";
import { PillButton, PillLink } from "./pill-button";

type DialogConfirmProps =
  | { onConfirm: () => void; confirmHref?: never }
  | { onConfirm?: never; confirmHref: string };

export type DialogProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  /** Only when it carries meaning, such as a permission or an error. */
  icon?: ReactNode;
  cancelLabel?: string;
  /**
   * Called when the cancel button is pressed. Defaults to `onClose`. Pass it
   * separately when the second button is a recordable choice (see
   * age-check-dialog.tsx), because Escape and the scrim always call `onClose`.
   */
  onCancel?: () => void;
  confirmLabel: string;
  confirmVariant?: "primary" | "on-blush";
  /** Extra content between the description and the buttons, such as a type-to-confirm field. */
  children?: ReactNode;
  /** Disables the confirm button, for example until a type-to-confirm field matches. */
  confirmDisabled?: boolean;
  /** Shows that the confirm action is running. The dialog keeps its size. */
  confirmPending?: boolean;
  confirmPendingLabel?: string;
  /** Hides the cancel button, leaving only the confirm button. */
  hideCancel?: boolean;
  /** Set to false for a decision that must be answered. */
  dismissible?: boolean;
} & DialogConfirmProps;

/**
 * The centred dialog. It asks one question and has at most two buttons.
 *
 * Pass `confirmHref` in place of `onConfirm` when confirming goes to another
 * page, so that the browser's own link behaviour works. The disabled, pending
 * and hidden-cancel options apply only to the button form.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  icon,
  cancelLabel = "cancel",
  onCancel,
  confirmLabel,
  onConfirm,
  confirmHref,
  confirmVariant = "primary",
  children,
  confirmDisabled = false,
  confirmPending,
  confirmPendingLabel,
  hideCancel = false,
  dismissible
}: DialogProps) {
  const titleId = useId();
  const descriptionId = useId();

  return (
    <ModalBase
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      describedBy={description ? descriptionId : undefined}
      dismissible={dismissible}
      className="max-w-[360px] px-[22px] py-6 text-center"
    >
      {icon ? (
        <div className="mx-auto mb-4 flex size-11 items-center justify-center rounded-full bg-blush text-blush-ink">
          {icon}
        </div>
      ) : null}
      <h2 id={titleId} className="text-statement text-balance text-ink">
        {title}
      </h2>
      {description ? (
        <p id={descriptionId} className="pt-s8 text-body text-slate">
          {description}
        </p>
      ) : null}
      {children ? <div className="pt-s20 text-left">{children}</div> : null}
      <div className="flex gap-s8 pt-s20">
        {!hideCancel ? (
          <PillButton type="button" size="compact" variant="secondary" onClick={onCancel ?? onClose} className="px-3">
            {cancelLabel}
          </PillButton>
        ) : null}
        {confirmHref ? (
          <PillLink size="compact" href={confirmHref} variant={confirmVariant} className="px-3">
            {confirmLabel}
          </PillLink>
        ) : (
          <PillButton
            size="compact"
            variant={confirmVariant}
            onClick={onConfirm}
            disabled={confirmDisabled}
            pending={confirmPending}
            pendingLabel={confirmPendingLabel}
            className="px-3"
          >
            {confirmLabel}
          </PillButton>
        )}
      </div>
    </ModalBase>
  );
}
