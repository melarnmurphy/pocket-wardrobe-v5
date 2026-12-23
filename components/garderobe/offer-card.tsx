"use client";

import { FieldError } from "./field";
import { formatAud } from "./format";
import { PillButton } from "./pill-button";
import { Tag, type TagTone } from "./tag";

export type OfferState = "pending" | "accepted" | "declined" | "withdrawn";
export type OfferAction = "accept" | "decline" | "withdraw" | "counter";

export type OfferCardProps = {
  amountCents: number;
  askCents: number;
  /** Whether the signed-in person sent this offer or received it. */
  direction: "sent" | "received";
  counterpartName: string;
  state: OfferState;
  note?: string | null;
  /** Each button shows only when its handler is passed. */
  onAccept?: () => void;
  onDecline?: () => void;
  onCounter?: () => void;
  onWithdraw?: () => void;
  /** The action that is running. The other buttons are disabled until it ends. */
  pendingAction?: OfferAction | null;
  error?: string | null;
};

const STATE: Record<OfferState, { label: string; tone: TagTone }> = {
  pending: { label: "offer open", tone: "highlight" },
  accepted: { label: "accepted", tone: "positive" },
  declined: { label: "declined", tone: "neutral" },
  withdrawn: { label: "withdrawn", tone: "neutral" }
};

/** An offer inside a thread, with the decision beside it. */
export function OfferCard({
  amountCents,
  askCents,
  direction,
  counterpartName,
  state,
  note,
  onAccept,
  onDecline,
  onCounter,
  onWithdraw,
  pendingAction = null,
  error
}: OfferCardProps) {
  const difference = askCents - amountCents;
  const comparison =
    difference === 0
      ? "the asking price"
      : `${formatAud(Math.abs(difference))} ${difference > 0 ? "under" : "over"} the ${formatAud(askCents)} ask`;
  const received = direction === "received";
  const open = state === "pending";

  const buttons: { action: OfferAction; label: string; busy: string; primary?: boolean; run?: () => void }[] = open
    ? received
      ? [
          { action: "accept", label: "accept", busy: "accepting", primary: true, run: onAccept },
          { action: "counter", label: "counter", busy: "sending", run: onCounter },
          { action: "decline", label: "decline", busy: "declining", run: onDecline }
        ]
      : [{ action: "withdraw", label: "withdraw offer", busy: "withdrawing", run: onWithdraw }]
    : [];
  const shown = buttons.filter((button) => button.run);

  return (
    <section aria-label={`offer of ${formatAud(amountCents)}`} className="border-y border-line-section py-s20">
      <div className="flex items-start justify-between gap-s14">
        <p className="text-body text-slate">{received ? `${counterpartName} offered` : `you offered ${counterpartName}`}</p>
        <Tag tone={STATE[state].tone}>{STATE[state].label}</Tag>
      </div>
      <p className={`pt-s8 text-numeral-md ${open || state === "accepted" ? "text-ink" : "text-ink-meta line-through decoration-1"}`}>
        {formatAud(amountCents)}
      </p>
      <p className="pt-s8 text-meta text-ink-meta">{comparison}</p>
      {note ? <p className="pt-s14 text-body text-slate-dark">{note}</p> : null}
      {open && received ? (
        <p className="pt-s14 text-meta text-ink-meta">Accepting reserves the piece for {counterpartName}. No money changes hands yet.</p>
      ) : null}
      {error ? (
        <div className="pt-s14">
          <FieldError>{error}</FieldError>
        </div>
      ) : null}
      {shown.length ? (
        <div className="flex flex-wrap gap-s8 pt-s20">
          {shown.map(({ action, label, busy, primary, run }) => (
            <PillButton
              key={action}
              type="button"
              size="compact"
              fullWidth={false}
              variant={primary ? "primary" : "secondary"}
              onClick={run}
              pending={pendingAction === action}
              pendingLabel={busy}
              disabled={pendingAction !== null && pendingAction !== action}
            >
              {label}
            </PillButton>
          ))}
        </div>
      ) : null}
    </section>
  );
}
