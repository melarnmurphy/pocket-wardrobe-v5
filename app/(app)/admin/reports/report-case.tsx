"use client";

import { useState, useTransition } from "react";
import { CutoutTile, Dialog, FieldError, PillButton, PillLink, Tag } from "@/components/garderobe";
import { readReason } from "@/components/garderobe/local-threads/report-reasons";
import type { ReportCase, ReportOutcome } from "@/lib/domain/listing-reports/schemas";
import { MARKET_TIME_ZONE } from "@/lib/domain/market-time";
import { showAppToast } from "@/lib/ui/app-toast";
import { closeReportAction, takeListingDownAction } from "./actions";

const ACTIONS = { "taken down": takeListingDownAction, "no action": closeReportAction } as const;

const dayFormat = new Intl.DateTimeFormat("en-AU", {
  timeZone: MARKET_TIME_ZONE,
  day: "numeric",
  month: "long",
  year: "numeric"
});
const formatDay = (at: string) => dayFormat.format(new Date(at));

/** Why the page of a listing cannot be opened, in the words of its state. */
function describeClosedPage(item: ReportCase): string | null {
  if (item.removed) return "This listing has been taken down after a report.";
  switch (item.status) {
    case "live":
      return null;
    case "reserved":
    case "handover arranged":
      return "This piece is being held for a buyer, so only the people involved can open its page.";
    case "sold":
      return "This piece has sold, so it can no longer be taken down.";
    default:
      return "The seller no longer has this up. Taking it down still stops them listing it again.";
  }
}

/** One reported listing, with what people said and the two ways to decide. */
export function ReportCaseItem({ item }: { item: ReportCase }) {
  const [confirming, setConfirming] = useState(false);
  const [running, setRunning] = useState<ReportOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startDecision] = useTransition();

  const title = item.title.toLowerCase();
  const note = describeClosedPage(item);
  const earlier = item.report_count - item.reports.length;

  const decide = (outcome: ReportOutcome) => {
    if (running) return;
    setError(null);
    setRunning(outcome);
    startDecision(async () => {
      const result = await ACTIONS[outcome](item.newest_report_id).catch(() => null);
      setRunning(null);
      setConfirming(false);
      if (result?.status === "success") showAppToast({ message: result.message, tone: "success" });
      else setError(result?.message ?? "We could not save that decision. Try again.");
    });
  };

  return (
    <article aria-label={title} className="flex flex-col gap-s20">
      <div className="flex items-start justify-between gap-s14">
        <div className="min-w-0">
          <h2 className="text-section text-ink [overflow-wrap:anywhere]">{title}</h2>
          <p className="pt-s8 text-meta text-ink-meta">
            {item.seller_name?.trim() ? `Listed by ${item.seller_name.trim()}.` : "The seller has not chosen a local name."} Reported by {item.people}{" "}
            {item.people === 1 ? "person" : "people"}, most recently on {formatDay(item.reported_at)}.
          </p>
        </div>
        <Tag tone={item.outcome === "taken down" ? "attention" : "neutral"}>{item.outcome ?? item.status}</Tag>
      </div>

      {item.photo_urls.length ? (
        <ul className="flex flex-wrap gap-s8">
          {item.photo_urls.map((url, index) => (
            <li key={index} className="w-[88px]">
              <CutoutTile src={url} alt={`${title}, photo ${index + 1}`} sizes="88px" />
            </li>
          ))}
        </ul>
      ) : null}
      {item.description ? (
        <p className="whitespace-pre-line text-body text-slate [overflow-wrap:anywhere]">{item.description}</p>
      ) : null}

      <ul aria-label="what people said" className="border-t border-line">
        {item.reports.map((report) => {
          const { reason, note: words } = readReason(report.reason);
          return (
            <li key={report.id} className="border-b border-line py-s14">
              <p className="text-item text-ink">{reason}</p>
              {words ? (
                <p className="whitespace-pre-line pt-s4 text-body text-slate [overflow-wrap:anywhere]">{words}</p>
              ) : null}
              <p className="pt-s4 text-meta text-ink-meta">{formatDay(report.created_at)}</p>
            </li>
          );
        })}
      </ul>
      {earlier > 0 ? (
        <p className="text-meta text-ink-meta">
          There {earlier === 1 ? "is 1 earlier report" : `are ${earlier} earlier reports`} as well.
        </p>
      ) : null}

      {item.outcome && item.decided_at ? (
        <p className="text-body text-slate [overflow-wrap:anywhere]">
          {item.outcome === "taken down" ? "Taken down" : "Closed with no action"} by{" "}
          {item.decided_by ?? "someone whose account has since closed"} on {formatDay(item.decided_at)}.
        </p>
      ) : note ? (
        <p className="text-body text-slate">{note}</p>
      ) : null}

      <div className="flex flex-wrap gap-s8">
        {item.status === "live" ? (
          <PillLink href={`/local/${item.listing_id}`} size="compact" variant="secondary" fullWidth={false}>
            open the listing
          </PillLink>
        ) : null}
        {!item.outcome && !item.removed && item.status !== "sold" ? (
          <PillButton
            type="button"
            size="compact"
            variant="secondary"
            fullWidth={false}
            onClick={() => setConfirming(true)}
          >
            take it down
          </PillButton>
        ) : null}
        {!item.outcome ? (
          <PillButton
            type="button"
            size="compact"
            variant="secondary"
            fullWidth={false}
            pending={running === "no action"}
            pendingLabel="closing"
            onClick={() => decide("no action")}
          >
            close, no action
          </PillButton>
        ) : null}
      </div>
      {error ? <FieldError>{error}</FieldError> : null}

      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={`take down ${title}?`}
        description="It stops being for sale, and any open chats and planned handover end. The seller is told it came down after a report, and cannot list this piece again. You cannot undo this."
        confirmLabel="take it down"
        confirmPending={running === "taken down"}
        confirmPendingLabel="working"
        onConfirm={() => decide("taken down")}
      />
    </article>
  );
}
