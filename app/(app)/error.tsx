"use client";

import { useEffect } from "react";
import { ErrorState, PillLink } from "@/components/garderobe";
import { PageFrame } from "@/components/garderobe/templates";

/** Shows inside the app shell, so the sidebar stays usable when one page fails. */
export default function AppError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <PageFrame>
      <ErrorState
        as="h1"
        onRetry={retry}
        reference={error.digest}
        action={
          <PillLink href="/wardrobe" variant="secondary" fullWidth={false}>
            go to the wardrobe
          </PillLink>
        }
      />
    </PageFrame>
  );
}
