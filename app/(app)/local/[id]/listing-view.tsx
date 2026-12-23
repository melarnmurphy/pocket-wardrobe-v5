"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  BackLink,
  HairlineListRow,
  PillButton,
  PillLink,
  Tag,
  TextArea,
  formatAud,
  formatWearCount
} from "@/components/garderobe";
import { DetailPage, PageSection } from "@/components/garderobe/templates";
import { CancelListingDialog } from "@/components/garderobe/local-threads/cancel-listing-dialog";
import { FormPanel, NOT_READY, type PanelOutcome } from "@/components/garderobe/local-threads/form-panel";
import { OfferPanel } from "@/components/garderobe/local-threads/offer-panel";
import { describeRecord, personName } from "@/components/garderobe/local-threads/person";
import { IdCheckedBadge } from "@/components/garderobe/identity/id-checked-badge";
import { ReportListingSheet } from "@/components/garderobe/local-threads/report-listing-sheet";
import { useSendKey } from "@/components/garderobe/local-threads/use-send-key";
import { SafetyPoints } from "@/components/garderobe/local-threads/safety-brief-dialog";
import { useSafetyGate, type SafetyRecord } from "@/components/garderobe/local-threads/safety-gate";
import type { ListingDetail, ListingStatus, ThreadSummary } from "@/lib/backend/schemas";
import { showAppToast } from "@/lib/ui/app-toast";
import { reportListingAction, startOfferAction, startThreadAction, withdrawListingAction } from "../actions";
import { PhotoGallery } from "./photo-gallery";

const STATUS_LABEL: Partial<Record<ListingStatus, string>> = {
  draft: "draft",
  reserved: "reserved",
  "handover arranged": "handover arranged",
  sold: "sold",
  expired: "no longer listed",
  withdrawn: "taken down"
};

type ListingViewProps = { detail: ListingDetail; safety: SafetyRecord; openThreads: ThreadSummary[] };

export function ListingView({ detail, safety, openThreads }: ListingViewProps) {
  const { listing, seller, is_mine: isMine, my_thread_id: threadId, removed_after_report: removed } = detail;
  const router = useRouter();
  const gate = useSafetyGate(safety);
  const [panel, setPanel] = useState<"offer" | "message" | "report" | "withdraw" | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);

  const close = () => setPanel(null);
  const sellerName = personName(seller?.local_name, "seller");
  const live = listing.status === "live";
  const takenDown = listing.status === "withdrawn" || listing.status === "expired";
  const status = STATUS_LABEL[listing.status];
  const title = listing.title.toLowerCase();

  const openThread = (id: string): PanelOutcome => {
    router.push(`/local/threads/${id}`);
    return { done: true };
  };

  const sendOffer = async (offerCents: number, message: string, idempotencyKey: string): Promise<PanelOutcome> => {
    const result = await gate.run(() => startOfferAction({ listingId: listing.id, offerCents, message, idempotencyKey }));
    if (!result) return NOT_READY;
    if (result.status === "error") return { done: false, error: result.message };
    return openThread(result.threadId);
  };

  const withdraw = async () => {
    setWithdrawing(true);
    const result = await withdrawListingAction(listing.id).catch(() => null);
    setWithdrawing(false);
    close();
    if (result?.status === "success") {
      showAppToast({ message: `${title} is off the market and still in your wardrobe` });
      router.refresh();
    } else {
      showAppToast({ message: result?.message ?? "We could not take that listing down. Try again.", tone: "error" });
    }
  };

  const ownerActions = (
    <>
      {openThreads.length ? (
        <PillLink
          size="compact"
          href={openThreads.length === 1 ? `/local/threads/${openThreads[0].id}` : "/local/threads"}
        >
          {openThreads.length === 1 ? "open the conversation" : `see ${openThreads.length} conversations`}
        </PillLink>
      ) : null}
      {live ? (
        <PillLink size="compact" variant={openThreads.length ? "secondary" : "primary"} href={`/local/edit/${listing.id}`}>
          edit listing
        </PillLink>
      ) : null}
      {takenDown ? (
        listing.piece_id && !removed ? (
          <PillLink size="compact" href={`/local/list/${listing.piece_id}`}>
            list it again
          </PillLink>
        ) : null
      ) : listing.status !== "sold" ? (
        <PillButton type="button" size="compact" variant="secondary" onClick={() => setPanel("withdraw")}>
          take it down
        </PillButton>
      ) : null}
    </>
  );

  const buyerActions = (
    <>
      {live && listing.negotiable ? (
        <PillButton type="button" size="compact" variant="secondary" onClick={() => setPanel("offer")}>
          make an offer
        </PillButton>
      ) : null}
      {threadId ? (
        <PillLink size="compact" href={`/local/threads/${threadId}`}>
          open the chat
        </PillLink>
      ) : (
        <PillButton type="button" size="compact" onClick={() => setPanel("message")}>
          message {sellerName}
        </PillButton>
      )}
    </>
  );

  const ownerHasActions = openThreads.length > 0 || (takenDown ? Boolean(listing.piece_id) && !removed : listing.status !== "sold");
  const buyerHasActions = live || threadId !== null;

  const ownerNote = live
    ? openThreads.length
      ? "This is your listing, and people are asking about it."
      : "This is your listing. People near your suburb can see it now, and you will hear when someone writes."
    : removed
      ? "Garderobe took this listing down after a report. It is no longer for sale, and this piece cannot be listed again."
      : takenDown
        ? "This is your listing. Nobody else can see it."
        : listing.status === "sold"
          ? "You sold this one, and it is being worn again."
          : "This is your listing. It is held while the two of you arrange the handover, so its details stay as the buyer saw them.";

  return (
    <>
      <DetailPage
        back={isMine ? <BackLink href="/local/mine" label="my listings" /> : <BackLink href="/local/nearby" label="nearby" />}
        media={<PhotoGallery photos={listing.photo_urls} title={title} dimmed={!live} />}
        summary={
          <>
            <div>
              <h1 className="text-title text-balance text-ink md:text-display">{title}</h1>
              <p className="pt-s14 text-numeral-md text-ink">{formatAud(listing.ask_cents)}</p>
              {live ? (
                <p className="pt-s8 text-meta text-ink-meta">
                  {listing.negotiable ? "Open to offers" : "The price is firm"}.{" "}
                  {isMine ? "The buyer pays you in person." : "You pay the seller in person."}
                </p>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-s8">
              {status ? <Tag tone={listing.status === "sold" ? "positive" : "highlight"}>{status}</Tag> : null}
              {listing.condition ? <Tag>{listing.condition}</Tag> : null}
              {listing.size ? <Tag>size {listing.size}</Tag> : null}
              {listing.brand ? <Tag>{listing.brand.toLowerCase()}</Tag> : null}
              {listing.wear_count !== null ? <Tag>{formatWearCount(listing.wear_count)}</Tag> : null}
            </div>
            {listing.description ? (
              <p className="whitespace-pre-line text-body text-slate-dark [overflow-wrap:anywhere]">{listing.description}</p>
            ) : null}
            {isMine ? (
              <p className="border-y border-line-section py-s14 text-body text-slate">{ownerNote}</p>
            ) : (
              <HairlineListRow
                className="border-t"
                title={[sellerName, (seller?.suburb ?? listing.suburb).toLowerCase()].join(", ")}
                meta={seller ? describeRecord(seller) : undefined}
                trailing={
                  seller?.id_checked_on && seller.id_check_mode ? (
                    <IdCheckedBadge checkedOn={seller.id_checked_on} mode={seller.id_check_mode} />
                  ) : undefined
                }
              />
            )}
            {!isMine && !buyerHasActions ? (
              <p className="text-body text-slate">
                {listing.status === "sold"
                  ? "This piece has sold."
                  : takenDown
                    ? "This piece has been taken down."
                    : "This piece is being held for someone else. It comes back if they change their mind."}
              </p>
            ) : null}
          </>
        }
        actions={isMine ? (ownerHasActions ? ownerActions : null) : buyerHasActions ? buyerActions : null}
      >
        {!isMine ? (
          <PageSection
            title="meeting up"
            action={
              <button
                type="button"
                onClick={() => setPanel("report")}
                className="min-h-8 shrink-0 rounded-control text-meta text-ink-meta underline underline-offset-4 hover:text-oxblood pointer-coarse:min-h-11"
              >
                report this listing
              </button>
            }
          >
            <SafetyPoints />
          </PageSection>
        ) : null}
      </DetailPage>

      <MessagePanel
        open={panel === "message"}
        sellerName={sellerName}
        onClose={close}
        onSubmit={async (message, idempotencyKey) => {
          const result = await gate.run(() => startThreadAction(listing.id, message, idempotencyKey));
          if (!result) return NOT_READY;
          return result.status === "error" ? { done: false, error: result.message } : openThread(result.threadId);
        }}
      />
      <OfferPanel open={panel === "offer"} askCents={listing.ask_cents} onClose={close} onSubmit={sendOffer} />
      <ReportListingSheet
        open={panel === "report"}
        onClose={close}
        onSubmit={async (reason) => {
          const result = await reportListingAction(listing.id, reason);
          if (result.status === "error") throw new Error(result.message);
          showAppToast({ message: "report sent, thank you" });
        }}
      />
      <CancelListingDialog
        open={panel === "withdraw"}
        openThreads={openThreads.length}
        hasHandover={listing.status === "handover arranged"}
        pending={withdrawing}
        onClose={close}
        onConfirm={withdraw}
      />
      {gate.dialogs}
    </>
  );
}

function MessagePanel({
  open,
  sellerName,
  onSubmit,
  onClose
}: {
  open: boolean;
  sellerName: string;
  onSubmit: (message: string, idempotencyKey: string) => Promise<PanelOutcome>;
  onClose: () => void;
}) {
  const sendKey = useSendKey();
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);

  return (
    <FormPanel
      open={open}
      onClose={onClose}
      title={`message ${sellerName}`}
      submitLabel="send message"
      pendingLabel="sending"
      onSubmit={async () => {
        const words = message.trim();
        if (!words) {
          setError("Write a message first.");
          return NOT_READY;
        }
        return onSubmit(words, sendKey.keyFor(words));
      }}
    >
      <TextArea
        label="message"
        maxLength={2000}
        placeholder="Is this still available? I could meet on Saturday."
        value={message}
        error={error}
        onChange={(event) => {
          setMessage(event.target.value);
          setError(null);
        }}
      />
    </FormPanel>
  );
}
