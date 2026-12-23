"use client";

import { ResaleTabs } from "../resale-tabs";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BackLink,
  Chip,
  CutoutTile,
  EmptyState,
  ErrorState,
  FieldError,
  PillLink,
  Tag,
  formatAud
} from "@/components/garderobe";
import { SplitView } from "@/components/garderobe/templates";
import { IdCheckedBadge } from "@/components/garderobe/identity/id-checked-badge";
import { BlockUserDialog } from "@/components/garderobe/local-threads/block-user-dialog";
import { ConfirmHandoverPanel } from "@/components/garderobe/local-threads/confirm-handover-panel";
import { NOT_READY, type PanelOutcome } from "@/components/garderobe/local-threads/form-panel";
import { MeetUpPanel } from "@/components/garderobe/local-threads/meet-up-panel";
import { NoShowSheet } from "@/components/garderobe/local-threads/no-show-sheet";
import { OfferDecisionDialog } from "@/components/garderobe/local-threads/offer-decision-dialog";
import { OfferPanel } from "@/components/garderobe/local-threads/offer-panel";
import { describeRecord, personName } from "@/components/garderobe/local-threads/person";
import { ReleaseDialog } from "@/components/garderobe/local-threads/release-dialog";
import { ReportListingSheet } from "@/components/garderobe/local-threads/report-listing-sheet";
import { useSafetyGate } from "@/components/garderobe/local-threads/safety-gate";
import type { Handover, ThreadDetail, ThreadMessage, ThreadSummary } from "@/lib/backend/schemas";
import { showAppToast } from "@/lib/ui/app-toast";
import type { ConversationChange } from "../action-result";
import { reportListingAction } from "../actions";
import { Composer } from "./composer";
import { ThreadList } from "./thread-list";
import { Timeline } from "./timeline";
import { useThreads } from "./use-threads";
import { describeClosed, describeNextStep, standingOf } from "./wording";

// Somebody in a thread has already been asked. The API asks again if it needs to.
const ALREADY_ASKED = { ageConfirmed: true, ageDeclined: false, briefSeen: true };

type Panel =
  | { kind: "offer"; counter: boolean }
  | { kind: "decline-offer" | "withdraw-offer"; offer: ThreadMessage }
  /** `replacing` is the plan on the screen when the panel opened, so nothing newer is replaced unseen. */
  | { kind: "meet-up"; replacing: Handover | null }
  | { kind: "confirm" | "no-show" | "release" | "report" | "block" };

type Running = { type: ConversationChange["type"]; id: string | null };

const openThreadId = (pathname: string) => pathname.match(/^\/local\/threads\/([^/]+)/)?.[1] ?? null;

function useNow(): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 30_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);
  return now;
}

export function ThreadsScreen({ threads: initialThreads, detail: initialDetail }: { threads: ThreadSummary[]; detail: ThreadDetail | null }) {
  // Moving between threads changes the address without a new page, so the list never blinks.
  const openId = openThreadId(usePathname());
  const gate = useSafetyGate(ALREADY_ASKED);
  const { threads, detail, failure, outgoing, refresh, change, send, retry } = useThreads(
    { threads: initialThreads, detail: initialDetail },
    openId,
    gate.run
  );
  const now = useNow();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [panel, setPanel] = useState<Panel | null>(null);
  const [running, setRunning] = useState<Running | null>(null);
  const [problem, setProblem] = useState<{ id: string | null; message: string } | null>(null);

  const summary = threads.find((thread) => thread.id === openId) ?? null;
  const role = detail?.thread.my_role ?? summary?.my_role ?? "buyer";
  const name = personName(detail?.counterpart.name ?? summary?.counterpart_name, role === "buyer" ? "seller" : "buyer");
  const close = () => setPanel(null);

  const openThread = (threadId: string) => {
    setProblem(null);
    window.history.pushState(null, "", `/local/threads/${threadId}`);
  };

  /** A button on a card. The reason for a refusal is shown on that card. */
  const act = async (request: ConversationChange, id: string | null = null) => {
    if (!openId || running) return;
    setRunning({ type: request.type, id });
    setProblem(null);
    try {
      const result = await change(openId, request);
      if (result?.status === "error") setProblem({ id, message: result.message });
    } catch {
      setProblem({ id, message: "Garderobe could not be reached. Nothing has changed, so try again." });
    } finally {
      setRunning(null);
    }
  };

  /** A form in a panel, which shows its own refusal and keeps what was typed. */
  const submit = async (request: ConversationChange): Promise<PanelOutcome> => {
    if (!openId) return NOT_READY;
    setProblem(null);
    const result = await change(openId, request);
    if (!result) return NOT_READY;
    return result.status === "error" ? { done: false, error: result.message } : { done: true };
  };

  const setDraft = (text: string) => openId && setDrafts((current) => ({ ...current, [openId]: text }));

  const list = threads.length ? (
    <ThreadList threads={threads} openId={openId} onOpen={openThread} />
  ) : (
    <div className="px-s20">
      <EmptyState
        title="no conversations yet"
        description="Message a seller about a piece, and what you say to each other is kept here."
        action={
          <PillLink href="/local/nearby" fullWidth={false}>
            see what is nearby
          </PillLink>
        }
      />
    </div>
  );

  let body = null;
  let composer = null;
  let panels = null;

  if (!openId) {
    body = threads.length ? (
      <EmptyState title="choose a conversation" description="Your offers and handovers are inside each one." />
    ) : null;
  } else if (!detail) {
    const gone = failure?.code === "not_found" || failure?.code === "forbidden";
    body = failure ? (
      gone ? (
        <EmptyState title="that conversation could not be found" description="Your other conversations are still in the list." />
      ) : (
        <ErrorState
          title="this conversation did not load"
          description="Nothing you sent has been lost. Try again in a moment."
          onRetry={() => void refresh(openId)}
        />
      )
    ) : (
      <p role="status" className="sr-only">
        Loading
      </p>
    );
  } else {
    const { thread, listing, handover, suggested_handover: suggestion, counterpart } = detail;
    const standing = standingOf(detail);
    const planned = handover && (handover.state === "proposed" || handover.state === "agreed") ? handover : null;
    const dealing = standing === "available" || standing === "held";
    const myOpenOffer = detail.messages.some(
      (message) => message.kind === "offer" && message.is_mine && message.offer_status === "pending"
    );
    const cardLeads =
      (suggestion !== null && !suggestion.proposed_by_me) ||
      (planned?.state === "proposed" && !planned.proposed_by_me) ||
      (planned?.state === "agreed" && !planned.confirmed_by_me) ||
      (standing === "available" &&
        detail.messages.some((message) => !message.is_mine && message.offer_status === "pending"));
    const nextStep = describeNextStep(detail, name);
    const busy = (type: Running["type"], id: string) => running?.type === type && running.id === id;
    const errorFor = (id: string) => (problem?.id === id ? problem.message : null);

    const controlsFor = (plan: Handover) => {
      if (thread.is_closed) return {};
      const unconfirmed = !plan.buyer_confirmed && !plan.seller_confirmed;
      const answer = (type: "agree" | "decline" | "cancel") => () => void act({ type, handoverId: plan.id }, plan.id);
      return {
        onAgree: answer("agree"),
        onDecline: answer("decline"),
        onCancel: answer("cancel"),
        // While a change waits for an answer, another time is suggested in its place.
        onChangeTime:
          dealing && unconfirmed && (plan === suggestion || !suggestion)
            ? () => setPanel({ kind: "meet-up", replacing: plan })
            : undefined,
        onConfirm: () => setPanel({ kind: "confirm" }),
        onNoShow:
          unconfirmed && now !== null && now >= Date.parse(plan.at) ? () => setPanel({ kind: "no-show" }) : undefined,
        pendingAction: (["agree", "decline", "cancel", "no-show"] as const).find((type) => busy(type, plan.id)) ?? null,
        error: errorFor(plan.id)
      };
    };

    body = (
      <Timeline
        detail={detail}
        name={name}
        outgoing={outgoing}
        onRetry={(item) => void retry(item)}
        offerControls={(offer) => {
          const live = offer.offer_status === "pending" && !thread.is_closed;
          return {
            onAccept:
              live && standing === "available"
                ? () => void act({ type: "accept-offer", offerId: offer.id }, offer.id)
                : undefined,
            onCounter: live && standing === "available" ? () => setPanel({ kind: "offer", counter: true }) : undefined,
            onDecline: live ? () => setPanel({ kind: "decline-offer", offer }) : undefined,
            onWithdraw: live ? () => setPanel({ kind: "withdraw-offer", offer }) : undefined,
            pendingAction: busy("accept-offer", offer.id)
              ? "accept"
              : busy("decline-offer", offer.id)
                ? "decline"
                : busy("withdraw-offer", offer.id)
                  ? "withdraw"
                  : null,
            error: errorFor(offer.id)
          };
        }}
        handoverControls={controlsFor}
      />
    );

    const actions = (
      <>
        {dealing && !planned ? (
          <Chip type="button" variant={standing === "held" ? "good-news" : "available"} onClick={() => setPanel({ kind: "meet-up", replacing: null })}>
            {handover?.state === "cancelled" ? "suggest another time" : "plan a handover"}
          </Chip>
        ) : null}
        {standing === "available" && !planned ? (
          <Chip type="button" onClick={() => setPanel({ kind: "offer", counter: false })}>
            {myOpenOffer ? "change your offer" : role === "buyer" ? "make an offer" : "suggest a price"}
          </Chip>
        ) : null}
        {thread.can_release ? (
          <Chip type="button" onClick={() => setPanel({ kind: "release" })}>
            {role === "seller" ? "release this piece" : "I can't take it"}
          </Chip>
        ) : null}
      </>
    );
    const hasActions = (dealing && !planned) || thread.can_release;

    composer = thread.takes_messages ? (
      <Composer
        name={name}
        quiet={cardLeads}
        draft={drafts[thread.id] ?? ""}
        onDraft={setDraft}
        onSend={async (text) => {
          const stopped = await send(thread.id, text);
          // The words go back where they were typed, unless something new is there.
          if (stopped) setDrafts((current) => ({ ...current, [thread.id]: current[thread.id] || text }));
        }}
      >
        {nextStep ? <p className="text-body text-slate">{nextStep}</p> : null}
        {problem && problem.id === null ? <FieldError>{problem.message}</FieldError> : null}
        {hasActions ? <div className="flex flex-wrap gap-s8">{actions}</div> : null}
      </Composer>
    ) : (
      <p className="text-body text-slate">{describeClosed(thread.state)}</p>
    );

    panels = (
      <>
        <OfferPanel
          open={panel?.kind === "offer"}
          counter={panel?.kind === "offer" && panel.counter}
          askCents={listing.ask_cents}
          onClose={close}
          onSubmit={(offerCents, note, idempotencyKey) => submit({ type: "offer", offerCents, note, idempotencyKey })}
        />
        <MeetUpPanel
          open={panel?.kind === "meet-up"}
          counterpartName={name}
          counterpartCheck={counterpart}
          current={panel?.kind === "meet-up" ? panel.replacing : null}
          onClose={close}
          onSubmit={(plan) =>
            submit(
              panel?.kind === "meet-up" && panel.replacing
                ? { type: "reschedule", handoverId: panel.replacing.id, plan }
                : { type: "propose", plan }
            )
          }
        />
        {handover ? (
          <>
            <ConfirmHandoverPanel
              open={panel?.kind === "confirm"}
              counterpartName={name}
              myRole={role}
              expectedCents={handover.paid_cents ?? listing.agreed_price_cents ?? listing.ask_cents}
              onClose={close}
              onSubmit={(paymentMethod, paidCents) =>
                submit({ type: "confirm", handoverId: handover.id, paymentMethod, paidCents })
              }
            />
            <NoShowSheet
              open={panel?.kind === "no-show"}
              counterpartName={name}
              placeName={handover.place_name}
              at={handover.at}
              onClose={close}
              onReport={() => {
                close();
                void act({ type: "no-show", handoverId: handover.id }, handover.id);
              }}
            />
          </>
        ) : null}
        {panel?.kind === "decline-offer" || panel?.kind === "withdraw-offer" ? (
          <OfferDecisionDialog
            open
            variant={panel.kind === "decline-offer" ? "decline" : "withdraw"}
            counterpartName={name}
            offerCents={panel.offer.offer_cents ?? 0}
            onClose={close}
            onConfirm={() => {
              close();
              void act({ type: panel.kind, offerId: panel.offer.id }, panel.offer.id);
            }}
          />
        ) : null}
        <ReleaseDialog
          open={panel?.kind === "release"}
          myRole={role}
          counterpartName={name}
          pending={running?.type === "release"}
          onClose={close}
          onConfirm={async () => {
            await act({ type: "release" });
            close();
          }}
        />
        <ReportListingSheet
          open={panel?.kind === "report"}
          onClose={close}
          onSubmit={async (reason) => {
            const result = await reportListingAction(listing.id, reason);
            if (result.status === "error") throw new Error(result.message);
            showAppToast({ message: "report sent, thank you" });
          }}
        />
        <BlockUserDialog
          open={panel?.kind === "block"}
          counterpartName={name}
          pending={running?.type === "block"}
          onClose={close}
          onConfirm={async () => {
            await act({ type: "block", userId: counterpart.id });
            close();
          }}
        />
      </>
    );
  }

  const title = detail?.listing.title ?? summary?.listing_title;
  const listingId = detail?.listing.id ?? summary?.listing_id;
  const askCents = detail?.listing.ask_cents ?? summary?.ask_cents;
  const agreedCents = detail?.listing.agreed_price_cents ?? null;
  const soldCents = detail?.listing.sold_for_cents ?? null;
  const price =
    soldCents !== null
      ? `sold for ${formatAud(soldCents)}`
      : agreedCents !== null
        ? `${formatAud(agreedCents)} agreed`
        : askCents !== undefined
          ? formatAud(askCents)
          : null;

  return (
    <>
      <SplitView
        active={openId ? "detail" : "list"}
        listHeader={
          <>
            <ResaleTabs />
            <h1 className="text-title text-ink">messages</h1>
          </>
        }
        list={list}
        detailLabel={openId ? `messages with ${name}` : "conversation"}
        detailHeader={
          openId && (detail || summary) ? (
            <div className="flex flex-col gap-s8">
              <div className="md:hidden">
                <BackLink href="/local/threads" label="messages" />
              </div>
              <div className="flex items-center gap-s14">
                <div className="w-[44px] shrink-0">
                  <CutoutTile src={detail?.listing.photo_url ?? summary?.listing_photo_url ?? null} alt="" sizes="44px" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-s14 gap-y-s4">
                    <h2 className="text-statement text-ink">{name}</h2>
                    <IdCheckedBadge
                      key={openId}
                      checkedOn={detail?.counterpart.id_checked_on}
                      mode={detail?.counterpart.id_check_mode ?? undefined}
                    />
                  </div>
                  <p className="pt-s4 text-meta text-ink-meta">
                    <Link
                      href={`/local/${listingId}`}
                      className="underline underline-offset-4 hover:text-oxblood"
                    >
                      {(title ?? "the listing").toLowerCase()}
                    </Link>
                    {price ? ` · ${price}` : ""}
                  </p>
                  {detail && describeRecord(detail.counterpart) ? (
                    <p className="pt-s4 text-meta text-ink-meta max-md:hidden">{describeRecord(detail.counterpart)}</p>
                  ) : null}
                </div>
                {detail && standingOf(detail) === "held" ? <Tag tone="highlight">held</Tag> : null}
              </div>
              {detail && detail.thread.state !== "blocked" ? (
                <div className="flex gap-s20 text-meta text-ink-meta">
                  {role === "buyer" ? (
                    <QuietButton onClick={() => setPanel({ kind: "report" })}>report this listing</QuietButton>
                  ) : null}
                  <QuietButton onClick={() => setPanel({ kind: "block" })}>block {name}</QuietButton>
                </div>
              ) : null}
            </div>
          ) : undefined
        }
        detail={body}
        composer={composer}
      />
      {panels}
      {gate.dialogs}
    </>
  );
}

function QuietButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-6 rounded-control underline underline-offset-4 hover:text-oxblood pointer-coarse:min-h-11"
    >
      {children}
    </button>
  );
}
