"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { ActionResult } from "@/app/local/action-result";
import { useSafetyGate } from "@/components/garderobe/local-threads/safety-gate";
import { PillButton, TextLink } from "@/components/garderobe/pill-button";
import { Tag } from "@/components/garderobe/tag";
import type { IdentityCheck, IdentityFailure } from "@/lib/backend/schemas";
import { showAppToast } from "@/lib/ui/app-toast";
import { ID_CHECK_CONSENT_VERSION } from "./consent";
import { ConsentDialog } from "./consent-dialog";
import { formatCheckDay } from "./dates";
import { IdCheckedBadge } from "./id-checked-badge";
import { leaveFor } from "./leave-for";
import { RemoveCheckDialog } from "./remove-check-dialog";
import { useIdentityCheck } from "./use-identity-check";

/** Each says what happened and what would help. None of them suggests that the person did wrong. */
const FAILURE_COPY: Record<Exclude<IdentityFailure, "under_18">, string> = {
  declined: "The check stopped before it finished, because Stripe did not have your agreement to go on.",
  document_expired: "The ID is out of date. One that has not expired will work.",
  document_unreadable: "Stripe could not read the ID. Good light and a flat surface usually fix that.",
  document_unsupported: "Stripe could not use that ID. A passport or an Australian driver licence usually works.",
  selfie_mismatch: "Stripe could not match the selfie to the photo on the ID. Good light and an uncovered face help.",
  other: "The check could not be finished this time. A second try often works."
};

export type IdentityCheckPanelProps = {
  initialCheck: IdentityCheck;
  ageConfirmed: boolean;
  ageDeclined: boolean;
  readAction: () => Promise<IdentityCheck | null>;
  startAction: (consentVersion: string) => Promise<ActionResult<{ url: string }>>;
  removeAction: () => Promise<ActionResult>;
};

/** The optional ID check on the account page, from the invitation to the result. */
export function IdentityCheckPanel({
  initialCheck,
  ageConfirmed,
  ageDeclined,
  readAction,
  startAction,
  removeAction
}: IdentityCheckPanelProps) {
  const { check, isPolling, refresh, clear } = useIdentityCheck(initialCheck, readAction);
  const [consentOpen, setConsentOpen] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const stillWanted = useRef(false);
  // The safety brief is about meeting someone, so only the age question applies here.
  const gate = useSafetyGate({ ageConfirmed, ageDeclined, briefSeen: true });

  // The browser's back button can restore this page exactly as it was left, with "opening" still showing.
  const wakeUp = useEffectEvent((event: PageTransitionEvent) => {
    if (!event.persisted) return;
    setConsentOpen(false);
    setRemoveOpen(false);
    setIsStarting(false);
    void refresh();
  });
  useEffect(() => {
    const onShow = (event: PageTransitionEvent) => wakeUp(event);
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  if (!check.available) return null;

  const openConsent = () => {
    setError(null);
    setConsentOpen(true);
  };

  async function start() {
    setError(null);
    setIsStarting(true);
    stillWanted.current = true;
    const result = await gate
      .run(() => startAction(ID_CHECK_CONSENT_VERSION))
      .catch(() => ({
        status: "error" as const,
        code: "internal",
        message: "We could not reach the ID check just now. Try again shortly."
      }));

    if (result?.status === "success" && !stillWanted.current) {
      // "Not now" was pressed while Stripe's page was being prepared, so nobody is sent there.
      setIsStarting(false);
      void refresh();
      return;
    }
    if (result?.status === "success") {
      // The button stays busy until the browser leaves.
      leaveFor(result.url);
      return;
    }
    setIsStarting(false);
    // Stripe already has this person's ID, or has finished with it, so the panel catches up.
    if (result?.code === "conflict") {
      setConsentOpen(false);
      showAppToast({ message: result.message });
      void refresh();
    } else if (result) {
      setError(result.message);
    }
  }

  async function checkAgain() {
    setIsRefreshing(true);
    const next = await refresh();
    setIsRefreshing(false);
    if (!next) showAppToast({ tone: "error", message: "We could not reach the ID check just now. Try again shortly." });
    else if (next.status === "pending") showAppToast({ message: "Stripe is still checking." });
  }

  // Such a result stays until a later check, so there is nothing to offer.
  const isUnder18 = check.status === "failed" && check.failure_reason === "under_18";

  const startButton = (label: string) => (
    <PillButton type="button" size="compact" variant="secondary" fullWidth={false} onClick={openConsent}>
      {label}
    </PillButton>
  );

  return (
    <div className="mt-s32 border-t border-line pt-s20">
      <div className="flex flex-wrap items-center gap-s8">
        <h3 ref={headingRef} tabIndex={-1} className="outline-none text-item text-ink">ID check, optional</h3>
        {check.mode === "test" ? <Tag>test mode</Tag> : null}
      </div>

      {/* It stays in place through every state, so a screen reader hears the result arrive. */}
      <div role="status" className="pt-s4 text-body text-slate">
        <StatusCopy check={check} isPolling={isPolling} />
      </div>

      <div className="flex flex-wrap items-center gap-x-s14 gap-y-s8 pt-s14 empty:hidden">
        {check.status === "none" ? startButton("check my ID") : null}
        {check.status === "failed" ? startButton(isUnder18 ? "check again" : "try again") : null}
        {check.status === "pending" && !isPolling ? (
          <>
            <PillButton
              type="button"
              size="compact"
              variant="secondary"
              fullWidth={false}
              pending={isRefreshing}
              pendingLabel="looking"
              onClick={checkAgain}
            >
              look again
            </PillButton>
            {startButton("start again")}
          </>
        ) : null}
        {check.status === "verified" ? <IdCheckedBadge checkedOn={check.checked_on} mode={check.mode} /> : null}
        {check.status !== "none" && !isUnder18 ? (
          <TextLink type="button" onClick={() => setRemoveOpen(true)}>
            remove my ID check
          </TextLink>
        ) : null}
      </div>

      {consentOpen ? (
        <ConsentDialog
          isTest={check.mode === "test"}
          pending={isStarting}
          error={error}
          onAgree={start}
          onClose={() => {
            stillWanted.current = false;
            setConsentOpen(false);
          }}
        />
      ) : null}
      {removeOpen ? (
        <RemoveCheckDialog
          status={check.status}
          removeAction={removeAction}
          onClose={() => setRemoveOpen(false)}
          onRemoved={() => {
            // The link that opened the dialog goes away with the check, so the focus moves to the heading.
            headingRef.current?.focus();
            setRemoveOpen(false);
            clear();
            showAppToast({ tone: "success", message: "Your ID check is removed." });
          }}
        />
      ) : null}
      {gate.dialogs}
    </div>
  );
}

function StatusCopy({ check, isPolling }: { check: IdentityCheck; isPolling: boolean }) {
  const date = check.checked_on ? ` on ${formatCheckDay(check.checked_on)}` : "";
  switch (check.status) {
    case "none":
      return (
        <p>
          Stripe can check your ID, and then other people see an &ldquo;ID checked&rdquo; badge on your listings and
          messages. You can buy and sell without it.
        </p>
      );
    case "pending":
      return isPolling ? (
        <p>Your ID is being checked. This usually takes less than a minute, and you can leave this page.</p>
      ) : (
        <p>
          Your ID is still being checked, which can take a little longer. If you left Stripe before the end, start
          again.
        </p>
      );
    case "verified":
      return (
        <p>
          {check.mode === "test" ? `This was a test${date}, so no real ID was checked. ` : `Your ID was checked${date}. `}
          This is the badge other people see.
        </p>
      );
    case "failed":
      if (check.failure_reason === "under_18") {
        return (
          <>
            <p>
              The check showed that you are under 18, so you can&apos;t buy or sell on Garderobe until you are 18. Your
              wardrobe still works as usual.
            </p>
            <p className="pt-s4">
              If that is wrong, or once you turn 18, check again with an ID that shows your date of birth. This result
              stays until then.
            </p>
          </>
        );
      }
      return (
        <>
          <p>{FAILURE_COPY[check.failure_reason ?? "other"]}</p>
          <p className="pt-s4">The check is optional, and nobody else sees that you tried.</p>
        </>
      );
  }
}
