import { unstable_rethrow } from "next/navigation";
import type { ReactNode } from "react";
import { EmptyState, PillLink, SignedOutState } from "@/components/garderobe";
import { PageFrame } from "@/components/garderobe/templates";
import { AuthenticationError } from "@/lib/auth";
import { isBackendError } from "@/lib/backend/errors";
import { Unreachable } from "./unreachable";

export type LoadFailureOptions = {
  /** Where signing in returns to. */
  next: string;
  signedOutTitle: string;
  /** What could not be shown, such as "nearby pieces". */
  what: string;
  goneTitle?: string;
  goneDescription?: string;
};

/**
 * The page to show when its data did not arrive. It returns the page rather
 * than throwing, because a thrown error loses its message in production.
 */
export function describeLoadFailure(error: unknown, options: LoadFailureOptions): ReactNode {
  const { next, signedOutTitle, what, goneTitle, goneDescription } = options;
  // Next.js throws to say that a page is dynamic, and that has to reach it.
  unstable_rethrow(error);

  if (error instanceof AuthenticationError || isBackendError(error, "unauthenticated")) {
    return (
      <PageFrame>
        <SignedOutState next={next} title={signedOutTitle} description="Sign in and you will come straight back here." />
      </PageFrame>
    );
  }

  if (goneTitle && (isBackendError(error, "not_found") || isBackendError(error, "forbidden"))) {
    return (
      <PageFrame>
        <EmptyState
          as="h1"
          title={goneTitle}
          description={goneDescription}
          action={
            <PillLink href="/local/nearby" fullWidth={false}>
              see what is nearby
            </PillLink>
          }
        />
      </PageFrame>
    );
  }

  console.error(error);
  return (
    <PageFrame>
      <Unreachable what={what} reference={isBackendError(error) ? (error.requestId ?? undefined) : undefined} />
    </PageFrame>
  );
}
