"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  Chip,
  HandoverCard,
  MessageBubble,
  OfferCard,
  PillLink,
  formatAud,
  formatMeetingTime
} from "@/components/garderobe";
import type { HandoverCardProps } from "@/components/garderobe/handover-card";
import type { OfferCardProps } from "@/components/garderobe/offer-card";
import { MEETING_TIME_ZONE } from "@/components/garderobe/local-threads/adelaide-time";
import type { Handover, ThreadDetail, ThreadMessage } from "@/lib/backend/schemas";
import type { Outgoing } from "./use-threads";
import { findPlanMessages } from "./plan-messages";
import { describeEvent, describeOldPlan, standingOf } from "./wording";

type OfferControls = Pick<OfferCardProps, "onAccept" | "onDecline" | "onCounter" | "onWithdraw" | "pendingAction" | "error">;
type HandoverControls = Pick<
  HandoverCardProps,
  "onAgree" | "onDecline" | "onCancel" | "onChangeTime" | "onConfirm" | "onNoShow" | "pendingAction" | "error"
>;

type TimelineProps = {
  detail: ThreadDetail;
  name: string;
  outgoing: Outgoing[];
  onRetry: (item: Outgoing) => void;
  offerControls: (offer: ThreadMessage) => OfferControls;
  handoverControls: (handover: Handover) => HandoverControls;
};

/** Messages, offers and the handover, in the order they happened. */
export function Timeline({ detail, name, outgoing, onRetry, offerControls, handoverControls }: TimelineProps) {
  const { messages, handover, suggested_handover: suggestion, listing, thread } = detail;
  const found = findPlanMessages(messages);
  // A suggested change sits directly under the plan it would replace, so that the two are read together.
  const planId = handover ? (suggestion ? found.change : found.plan) : null;

  const card = (handover: Handover, suggestedChange: boolean) => (
    <HandoverCard
      key={handover.id}
      suggestedChange={suggestedChange}
      quiet={!suggestedChange && suggestion !== null && !suggestion.proposed_by_me}
      placeName={handover.place_name}
      placeSuburb={handover.place_suburb}
      placeNote={handover.place_note}
      at={handover.at}
      timeZone={MEETING_TIME_ZONE}
      state={handover.state}
      proposedByMe={handover.proposed_by_me}
      counterpartName={name}
      priceCents={
        handover.state === "completed"
          ? (listing.sold_for_cents ?? handover.paid_cents)
          : (listing.agreed_price_cents ?? listing.ask_cents)
      }
      alreadyReserved={standingOf(detail) === "held"}
      confirmedByMe={handover.confirmed_by_me}
      confirmedByThem={thread.my_role === "buyer" ? handover.seller_confirmed : handover.buyer_confirmed}
      {...handoverControls(handover)}
    />
  );
  const plan = handover ? (
    <>
      {card(handover, false)}
      {suggestion ? card(suggestion, true) : null}
    </>
  ) : null;

  const show = (message: ThreadMessage): ReactNode => {
    switch (message.kind) {
      case "offer":
        return (
          <OfferCard
            amountCents={message.offer_cents ?? 0}
            askCents={listing.ask_cents}
            direction={message.is_mine ? "sent" : "received"}
            counterpartName={name}
            state={message.offer_status ?? "pending"}
            note={message.body || null}
            {...offerControls(message)}
          />
        );
      case "handover proposal":
        return message.id === planId ? plan : <MessageBubble from="system">{describeOldPlan(message, name)}</MessageBubble>;
      case "system":
        return <MessageBubble from="system">{describeEvent(message, name)}</MessageBubble>;
      default:
        return (
          <MessageBubble
            from={message.is_mine ? "me" : "them"}
            senderName={name}
            sentAt={formatMeetingTime(message.sent_at, MEETING_TIME_ZONE)?.time}
          >
            {message.body}
          </MessageBubble>
        );
    }
  };

  const last = outgoing.at(-1);
  const lastMessage = messages.at(-1);

  return (
    <FollowingScroll
      threadId={thread.id}
      lastKey={last?.localId ?? lastMessage?.id ?? ""}
      lastIsMine={Boolean(last ?? lastMessage?.is_mine)}
    >
      {messages.map((message, index) => {
        const day = formatMeetingTime(message.sent_at, MEETING_TIME_ZONE)?.day;
        const previous = messages[index - 1];
        const newDay = !previous || formatMeetingTime(previous.sent_at, MEETING_TIME_ZONE)?.day !== day;
        return (
          <Fragment key={message.id}>
            {newDay && day ? <MessageBubble from="system">{day}</MessageBubble> : null}
            {show(message)}
          </Fragment>
        );
      })}
      {plan && !planId ? plan : null}
      {outgoing.map((item) => (
        <MessageBubble key={item.localId} from="me" status={item.status} onRetry={() => onRetry(item)}>
          {item.body}
        </MessageBubble>
      ))}
      {thread.state === "completed" ? <Finished detail={detail} name={name} /> : null}
    </FollowingScroll>
  );
}

/** A finished sale is the best thing that happens here, so it is said warmly. */
function Finished({ detail, name }: { detail: ThreadDetail; name: string }) {
  const { listing, handover, thread } = detail;
  const title = (listing.title ?? "piece").toLowerCase();
  const paid = listing.sold_for_cents ?? handover?.paid_cents ?? null;
  const selling = thread.my_role === "seller";

  return (
    <section aria-label="this sale is complete" className="flex flex-col items-start gap-s14 border-y border-line-section py-s32">
      <h2 className="text-title text-balance text-ink">{selling ? "it has a new home" : "it is yours now"}</h2>
      <p className="text-body text-slate">
        {selling
          ? `${name} has the ${title}${paid ? `, and you have ${formatAud(paid)}` : ""}. That is one more piece being worn instead of thrown away.`
          : `Enjoy wearing the ${title}. You gave a good piece a longer life, and you bought it from someone close by.`}
      </p>
      <p className="text-body text-slate">You can still write to each other here if anything needs sorting out.</p>
      <PillLink href={selling ? "/wardrobe" : "/local/nearby"} size="compact" variant="secondary" fullWidth={false}>
        {selling ? "sell another piece" : "see what else is nearby"}
      </PillLink>
    </section>
  );
}

/**
 * Keeps the newest message in view while the person is at the bottom. Someone who
 * has scrolled up to read is left there, with a chip that says more has arrived.
 */
function FollowingScroll({
  threadId,
  lastKey,
  lastIsMine,
  children
}: {
  threadId: string;
  lastKey: string;
  lastIsMine: boolean;
  children: ReactNode;
}) {
  const end = useRef<HTMLDivElement>(null);
  const near = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const shown = useRef({ threadId: "", lastKey: "" });
  const [waiting, setWaiting] = useState(false);

  const toEnd = () => end.current?.scrollIntoView({ block: "end" });

  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = { threadId, lastKey };
    if (before.threadId === threadId && before.lastKey === lastKey) return;
    if (before.threadId !== threadId || lastIsMine || atBottom.current) toEnd();
    else setWaiting(true);
  }, [threadId, lastKey, lastIsMine]);

  useEffect(() => {
    if (!near.current) return;
    const observer = new IntersectionObserver((entries) => {
      atBottom.current = entries.at(-1)?.isIntersecting ?? true;
      if (atBottom.current) setWaiting(false);
    });
    observer.observe(near.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="relative flex min-h-full flex-col justify-end gap-s14">
      {children}
      {waiting ? (
        <div className="sticky bottom-0 z-10 flex justify-center max-md:bottom-44">
          <Chip type="button" variant="good-news" onClick={toEnd}>
            new message
          </Chip>
        </div>
      ) : null}
      <div ref={near} aria-hidden="true" className="pointer-events-none absolute bottom-0 h-32 w-px" />
      {/* On a phone the message field covers the bottom of the page, so this scrolls as far as it can. */}
      <div ref={end} className="max-md:scroll-mb-[50dvh]" />
    </div>
  );
}
