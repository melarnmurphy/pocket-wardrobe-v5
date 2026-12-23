"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PillButton } from "@/components/garderobe";
import { PageSection } from "@/components/garderobe/templates";
import { confirmAgeAction as defaultConfirmAgeAction } from "@/app/local/actions";

type AgeReconfirmSectionProps = {
  ageDeclined: boolean;
  confirmAgeAction?: () => Promise<void>;
};

/**
 * The self-service reversal for a permanent-by-default age decline: a user
 * who previously said they were under 18 can reconfirm here once that's no
 * longer true, rather than being locked out of local threads forever.
 * confirmAge() clears age_declined_at as well as setting age_confirmed_at,
 * so this is the only step needed: the gate itself (ListingGate) re-reads
 * the profile on next render and lets them through.
 */
export function AgeReconfirmSection({
  ageDeclined,
  confirmAgeAction = defaultConfirmAgeAction
}: AgeReconfirmSectionProps) {
  const router = useRouter();
  const [isBusy, setIsBusy] = useState(false);

  if (!ageDeclined) {
    return null;
  }

  return (
    <PageSection title="local threads">
      <p className="pb-s20 text-body text-slate">
        Local threads is off, because you said you were under 18. If that has changed, you can confirm your age again.
      </p>
      <PillButton
        type="button"
        size="compact"
        fullWidth={false}
        variant="secondary"
        pending={isBusy}
        pendingLabel="confirming"
        onClick={async () => {
          setIsBusy(true);
          await confirmAgeAction();
          setIsBusy(false);
          router.refresh();
        }}
      >
        confirm you&apos;re 18 or over
      </PillButton>
    </PageSection>
  );
}
