"use client";

import { useRef, useState } from "react";
import { PillButton } from "@/components/garderobe/pill-button";
import type { IdentityCheck } from "@/lib/backend/schemas";
import { showAppToast } from "@/lib/ui/app-toast";
import { IdentityCheckPanel, type IdentityCheckPanelProps } from "./identity-check-panel";

/** For someone back from Stripe when the result cannot be read. A retry opens the usual panel in place. */
export function IdentityCheckUnread(props: Omit<IdentityCheckPanelProps, "initialCheck">) {
  const [check, setCheck] = useState<IdentityCheck | null>(null);
  const [isReading, setIsReading] = useState(false);
  const regionRef = useRef<HTMLDivElement>(null);

  async function retry() {
    setIsReading(true);
    const next = await props.readAction().catch(() => null);
    setIsReading(false);
    if (!next) {
      showAppToast({ tone: "error", message: "We still could not reach the ID check. Try again shortly." });
      return;
    }
    // The button is about to go, so the focus moves to what replaces it.
    regionRef.current?.focus();
    setCheck(next);
  }

  return (
    <div ref={regionRef} tabIndex={-1} className="outline-none">
      {check ? (
        <IdentityCheckPanel {...props} initialCheck={check} />
      ) : (
        <div className="mt-s32 border-t border-line pt-s20">
          <h3 className="text-item text-ink">ID check, optional</h3>
          <p role="status" className="pt-s4 text-body text-slate">
            We could not reach the ID check just now, so we can&apos;t show how it went. What you did at Stripe is not
            lost.
          </p>
          <div className="pt-s14">
            <PillButton
              type="button"
              size="compact"
              variant="secondary"
              fullWidth={false}
              pending={isReading}
              pendingLabel="looking"
              onClick={retry}
            >
              look again
            </PillButton>
          </div>
        </div>
      )}
    </div>
  );
}
