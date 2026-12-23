"use client";

import { useState } from "react";
import { MoneyField, SegmentedChips } from "@/components/garderobe";
import type { PaymentMethod } from "@/lib/backend/schemas";
import { FormPanel, NOT_READY, type PanelOutcome } from "./form-panel";

type ConfirmHandoverPanelProps = {
  open: boolean;
  counterpartName: string;
  myRole: "buyer" | "seller";
  /** What the two of them settled on, which fills in the amount. */
  expectedCents: number;
  onSubmit: (paymentMethod: PaymentMethod, paidCents: number) => Promise<PanelOutcome>;
  onClose: () => void;
};

const METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "cash", label: "cash" },
  { value: "payid", label: "PayID" },
  { value: "bank transfer", label: "bank transfer" }
];

export function ConfirmHandoverPanel(props: ConfirmHandoverPanelProps) {
  return props.open ? <OpenConfirmHandoverPanel {...props} /> : null;
}

function OpenConfirmHandoverPanel({ counterpartName, myRole, expectedCents, onSubmit, onClose }: ConfirmHandoverPanelProps) {
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [cents, setCents] = useState<number | null>(expectedCents);
  const [error, setError] = useState<string | null>(null);

  return (
    <FormPanel
      open
      onClose={onClose}
      title="mark it handed over"
      description={
        myRole === "seller"
          ? `Do this once ${counterpartName} has the piece and you have been paid.`
          : "Do this once you have the piece and are happy with it."
      }
      submitLabel="confirm handover"
      pendingLabel="saving"
      onSubmit={async () => {
        if (cents === null) {
          setError("Enter what was paid, such as 45. Enter 0 if it was a gift.");
          return NOT_READY;
        }
        return onSubmit(method, cents);
      }}
    >
      <SegmentedChips
        legend={myRole === "seller" ? "how you were paid" : "how you paid"}
        value={method}
        onChange={setMethod}
        options={METHODS}
      />
      <MoneyField
        label="amount paid"
        required
        defaultValueCents={expectedCents}
        error={error}
        onChangeCents={(next) => {
          setCents(next);
          setError(null);
        }}
      />
      <p className="text-body text-slate">
        This is a record for the two of you, and it helps other people price their pieces. Garderobe never handles the money.
      </p>
    </FormPanel>
  );
}
