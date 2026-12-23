"use client";

import { useState } from "react";
import { MoneyField, TextArea, formatAud } from "@/components/garderobe";
import { useSendKey } from "./use-send-key";
import { FormPanel, NOT_READY, type PanelOutcome } from "./form-panel";

type OfferPanelProps = {
  open: boolean;
  /** A counter-offer answers one that is already open. */
  counter?: boolean;
  askCents: number;
  onSubmit: (offerCents: number, note: string, idempotencyKey: string) => Promise<PanelOutcome>;
  onClose: () => void;
};

export function OfferPanel({ open, counter = false, askCents, onSubmit, onClose }: OfferPanelProps) {
  const [cents, setCents] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const sendKey = useSendKey();

  const close = () => {
    sendKey.forget();
    setCents(null);
    setNote("");
    setError(null);
    onClose();
  };

  return (
    <FormPanel
      open={open}
      onClose={close}
      title={counter ? "suggest another price" : "make an offer"}
      description={`The asking price is ${formatAud(askCents)}. An offer is not a payment, and you can withdraw it until it is answered.`}
      submitLabel="send offer"
      pendingLabel="sending"
      onSubmit={async () => {
        if (cents === null) {
          setError("Enter an amount in dollars, such as 45 or 45.50.");
          return NOT_READY;
        }
        const words = note.trim();
        return onSubmit(cents, words, sendKey.keyFor(cents, words));
      }}
    >
      <MoneyField
        label="your offer"
        required
        error={error}
        onChangeCents={(next) => {
          setCents(next);
          setError(null);
        }}
      />
      <TextArea
        label="message"
        optional
        rows={3}
        maxLength={2000}
        hint="Say when you could meet, or ask anything the photos do not answer."
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
    </FormPanel>
  );
}
