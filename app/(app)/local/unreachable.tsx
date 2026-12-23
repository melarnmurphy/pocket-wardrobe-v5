"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { ErrorState, PillLink } from "@/components/garderobe";

/** Shown in place of a resale page when the service behind it does not answer. */
export function Unreachable({ what, reference }: { what: string; reference?: string }) {
  const router = useRouter();
  const [retrying, startRetry] = useTransition();

  return (
    <ErrorState
      as="h1"
      title={`we could not load ${what}`}
      description="Garderobe could not be reached just now. Nothing you saved has been lost. Try again, or come back in a few minutes."
      onRetry={() => startRetry(() => router.refresh())}
      retryPending={retrying}
      reference={reference}
      action={
        <PillLink href="/wardrobe" variant="secondary" fullWidth={false}>
          go to the wardrobe
        </PillLink>
      }
    />
  );
}
