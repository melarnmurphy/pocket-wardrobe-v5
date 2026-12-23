"use client";

import { useEffect } from "react";
import { ErrorState, PillLink } from "@/components/garderobe";
import { PageFrame } from "@/components/garderobe/templates";

export default function RootError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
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
          <PillLink href="/" variant="secondary" fullWidth={false}>
            go to the front page
          </PillLink>
        }
      />
    </PageFrame>
  );
}
