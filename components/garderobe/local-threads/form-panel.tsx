"use client";

import { useId, useState, type FormEvent, type ReactNode } from "react";
import { FieldError, PillButton, SidePanel } from "@/components/garderobe";

/**
 * What happened to a submission. `error` null means that the person stopped,
 * such as by closing the age question, so there is nothing to explain.
 */
export type PanelOutcome = { done: true } | { done: false; error: string | null };

/** One of a panel's fields is not ready, and the field already says why. */
export const NOT_READY: PanelOutcome = { done: false, error: null };

type FormPanelProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  submitLabel: string;
  pendingLabel: string;
  /** The panel stays open, with everything typed, unless this reports that it is done. */
  onSubmit: () => Promise<PanelOutcome>;
  children: ReactNode;
};

/** A side panel holding one short form. */
export function FormPanel({ open, onClose, title, description, submitLabel, pendingLabel, onSubmit, children }: FormPanelProps) {
  const formId = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setError(null);
    onClose();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const outcome = await onSubmit();
      if (outcome.done) close();
      else setError(outcome.error);
    } catch {
      setError("Garderobe could not be reached. Nothing was sent, so try again.");
    } finally {
      setPending(false);
    }
  };

  return (
    <SidePanel
      open={open}
      onClose={close}
      title={title}
      description={description}
      footer={
        <PillButton type="submit" form={formId} size="compact" pending={pending} pendingLabel={pendingLabel}>
          {submitLabel}
        </PillButton>
      }
    >
      <form id={formId} noValidate onSubmit={submit} className="flex flex-col gap-s32 pt-s8">
        {children}
        {error ? <FieldError>{error}</FieldError> : null}
      </form>
    </SidePanel>
  );
}
