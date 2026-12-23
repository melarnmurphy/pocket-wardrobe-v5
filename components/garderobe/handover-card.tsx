"use client";

import { FieldError } from "./field";
import { formatAud, formatMeetingTime } from "./format";
import { PillButton } from "./pill-button";
import { Tag, type TagTone } from "./tag";

export type HandoverState = "proposed" | "agreed" | "completed" | "missed" | "cancelled";
export type HandoverAction = "agree" | "decline" | "cancel" | "confirm" | "no-show";

export type HandoverCardProps = {
  placeName: string;
  placeSuburb: string;
  placeNote?: string | null;
  /** The meeting time as an ISO timestamp. */
  at: string;
  /** Meetings are local, so the time is shown where the meeting happens. */
  timeZone?: string;
  state: HandoverState;
  proposedByMe: boolean;
  counterpartName: string;
  priceCents?: number | null;
  /** The piece is already kept for this buyer, so agreeing settles only the time and place. */
  alreadyReserved?: boolean;
  /** A different time for a plan that both people have agreed, which stands until this is agreed. */
  suggestedChange?: boolean;
  /** Something else on the page needs an answer first, so no button here is the primary one. */
  quiet?: boolean;
  /** Who has already said that the piece changed hands. */
  confirmedByMe?: boolean;
  confirmedByThem?: boolean;
  /** Each button shows only when its handler is passed and the state allows it. */
  onAgree?: () => void;
  onDecline?: () => void;
  onCancel?: () => void;
  /** Opens the way to suggest another time. It shows until somebody confirms the handover. */
  onChangeTime?: () => void;
  onConfirm?: () => void;
  /** Pass this only once the meeting time has gone. */
  onNoShow?: () => void;
  pendingAction?: HandoverAction | null;
  error?: string | null;
};

const TONE: Record<HandoverState, TagTone> = {
  proposed: "highlight",
  agreed: "highlight",
  completed: "positive",
  missed: "neutral",
  cancelled: "neutral"
};

/** Where and when two people meet, and what each of them needs to do next. */
export function HandoverCard({
  placeName,
  placeSuburb,
  placeNote,
  at,
  timeZone = "Australia/Adelaide",
  state,
  proposedByMe,
  counterpartName,
  priceCents,
  alreadyReserved = false,
  suggestedChange = false,
  quiet = false,
  confirmedByMe = false,
  confirmedByThem = false,
  onAgree,
  onDecline,
  onCancel,
  onChangeTime,
  onConfirm,
  onNoShow,
  pendingAction = null,
  error
}: HandoverCardProps) {
  const when = formatMeetingTime(at, timeZone);

  const status = {
    proposed: proposedByMe ? `waiting for ${counterpartName}` : "waiting for you",
    agreed: "agreed",
    completed: "handed over",
    missed: "missed",
    cancelled: "cancelled"
  }[state];

  const nextStep =
    state === "proposed"
      ? proposedByMe
        ? suggestedChange
          ? `The agreed plan stands unless ${counterpartName} agrees to this one.`
          : alreadyReserved
            ? `The piece stays reserved while ${counterpartName} decides on this time.`
            : `The piece is reserved once ${counterpartName} agrees.`
        : suggestedChange
          ? `${counterpartName} suggested this instead. The agreed plan stands unless you agree to this one.`
          : alreadyReserved
            ? `${counterpartName} suggested this. The piece is already reserved, so agreeing just settles the time and place.`
            : `${counterpartName} suggested this. Agreeing reserves the piece.`
      : state === "agreed"
        ? confirmedByMe
          ? `You have confirmed. The sale is complete once ${counterpartName} does too.`
          : confirmedByThem
            ? `${counterpartName} has confirmed. Confirm once the piece has changed hands.`
            : "Pay in person, with cash or PayID. No money moves through Garderobe."
        : null;

  const changeTime = { action: "change-time", label: "suggest another time", busy: "opening", run: onChangeTime } as const;
  const buttons: {
    action: HandoverAction | "change-time";
    label: string;
    busy: string;
    primary?: boolean;
    run?: () => void;
  }[] =
    state === "proposed"
      ? proposedByMe
        ? [changeTime, { action: "cancel", label: "withdraw", busy: "withdrawing", run: onCancel }]
        : [
            { action: "agree", label: "agree", busy: "agreeing", primary: true, run: onAgree },
            changeTime,
            { action: "decline", label: "decline", busy: "declining", run: onDecline }
          ]
      : state === "agreed" && !confirmedByMe
        ? [
            { action: "confirm", label: "mark handed over", busy: "saving", primary: true, run: onConfirm },
            ...(confirmedByThem ? [] : [changeTime]),
            { action: "no-show", label: "they did not come", busy: "saving", run: onNoShow },
            { action: "cancel", label: "cancel", busy: "cancelling", run: onCancel }
          ]
        : [];
  const shown = buttons.filter((button) => button.run);
  const over = state === "missed" || state === "cancelled";

  return (
    <section aria-label={`${suggestedChange ? "suggested change, handover" : "handover"} at ${placeName}`} className="border-y border-line-section py-s20">
      <div className="flex items-start justify-between gap-s14">
        <p className="text-body text-slate">{suggestedChange ? "suggested change" : "the handover"}</p>
        <Tag tone={TONE[state]}>{status}</Tag>
      </div>
      <div className="flex flex-wrap items-baseline gap-x-s32 gap-y-s14 pt-s8">
        <p className={over ? "text-ink-meta" : "text-ink"}>
          <time dateTime={at}>
            <span className="block text-numeral-md">{when?.time ?? "time to be set"}</span>
            {when ? <span className="block pt-s8 text-meta text-ink-meta">{when.day}</span> : null}
          </time>
        </p>
        <div className="min-w-0 flex-1 basis-52">
          <p className="text-item text-ink">
            {placeName}, {placeSuburb}
          </p>
          <p className="pt-s4 text-meta text-ink-meta">
            {[placeNote, priceCents === null || priceCents === undefined ? null : formatAud(priceCents)]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
      </div>
      {nextStep ? <p className="pt-s14 text-body text-slate">{nextStep}</p> : null}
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
              variant={primary && !quiet ? "primary" : "secondary"}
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
