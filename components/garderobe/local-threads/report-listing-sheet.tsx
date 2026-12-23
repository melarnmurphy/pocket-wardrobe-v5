"use client";

import { useState, type FormEvent } from "react";
import { FieldError, PillButton, Select, SidePanel, TextArea } from "@/components/garderobe";

const REASONS = [
  "fake or misleading",
  "inappropriate content",
  "unsafe or harassing behaviour",
  "spam",
  "something else"
] as const;
const OTHER = "something else";
/** The API stores one reason of up to 500 characters. */
const MAX_DETAIL = 460;

type ReportListingSheetProps = {
  open: boolean;
  /** Rejects with a message that is safe to show. */
  onSubmit: (reason: string) => Promise<void>;
  onClose: () => void;
};

/** Reports a listing. The person who listed it never learns who did. */
export function ReportListingSheet({ open, onSubmit, onClose }: ReportListingSheetProps) {
  const [sending, setSending] = useState(false);
  return (
    <SidePanel
      open={open}
      onClose={onClose}
      title="report this listing"
      description="Tell us what is wrong. The other person is never told that you reported them."
      footer={
        <PillButton type="submit" form="report-listing" size="compact" pending={sending} pendingLabel="sending">
          send report
        </PillButton>
      }
    >
      <ReportForm onSubmit={onSubmit} onDone={onClose} onSending={setSending} sending={sending} />
    </SidePanel>
  );
}

function ReportForm({
  onSubmit,
  onDone,
  onSending,
  sending
}: {
  onSubmit: ReportListingSheetProps["onSubmit"];
  onDone: () => void;
  onSending: (sending: boolean) => void;
  sending: boolean;
}) {
  const [reason, setReason] = useState("");
  const [detail, setDetail] = useState("");
  const [errors, setErrors] = useState<{ reason?: string; detail?: string; form?: string }>({});

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (sending) return;
    const words = detail.trim();
    if (!reason) return setErrors({ reason: "Choose the reason that fits best." });
    if (reason === OTHER && !words) return setErrors({ detail: "Say what is wrong in a few words." });

    setErrors({});
    onSending(true);
    try {
      await onSubmit(words ? (reason === OTHER ? words : `${reason}: ${words}`) : reason);
      onDone();
    } catch (error) {
      setErrors({ form: error instanceof Error ? error.message : "We could not send that report. Try again." });
    } finally {
      onSending(false);
    }
  };

  return (
    <form id="report-listing" noValidate onSubmit={submit} className="flex flex-col gap-s32 pt-s8">
      <Select
        label="what is wrong"
        placeholder="choose a reason"
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        options={REASONS.map((value) => ({ value, label: value }))}
        error={errors.reason}
      />
      <TextArea
        label="what happened"
        optional={reason !== OTHER}
        maxLength={MAX_DETAIL}
        value={detail}
        onChange={(event) => setDetail(event.target.value)}
        error={errors.detail}
      />
      {errors.form ? <FieldError>{errors.form}</FieldError> : null}
    </form>
  );
}
