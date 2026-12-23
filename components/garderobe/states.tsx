"use client";

import type { ReactNode } from "react";
import { PillButton, PillLink } from "./pill-button";

type HeadingLevel = "h1" | "h2" | "h3" | "h4";

type StatePanelProps = {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  picture?: ReactNode;
  footnote?: ReactNode;
  as?: HeadingLevel;
  role?: "alert";
};

function StatePanel({ title, description, action, picture, footnote, as: Heading = "h2", role }: StatePanelProps) {
  return (
    <section role={role} className="max-w-xl py-s32 md:py-s46">
      {picture ? <div className="pb-s32">{picture}</div> : null}
      <Heading className="text-section text-balance text-ink md:text-title">{title}</Heading>
      {description ? <div className="pt-s14 text-body text-slate">{description}</div> : null}
      {action ? <div className="flex flex-wrap items-center gap-s8 pt-s32">{action}</div> : null}
      {footnote ? <p className="pt-s20 text-meta text-ink-meta">{footnote}</p> : null}
    </section>
  );
}

export type EmptyStateProps = {
  /** Says what belongs here, such as "nothing listed yet". */
  title: string;
  /** Says what happens after the next step. */
  description?: ReactNode;
  /** The next step. An empty state without one is a dead end. */
  action?: ReactNode;
  picture?: ReactNode;
  as?: HeadingLevel;
};

/** Shown when a list has nothing in it. */
export function EmptyState(props: EmptyStateProps) {
  return <StatePanel {...props} />;
}

export type ErrorStateProps = {
  title?: string;
  description?: ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
  retryPending?: boolean;
  /** A second way out, such as a PillLink to the wardrobe. */
  action?: ReactNode;
  /** The error digest, which support can match to a log entry. */
  reference?: string;
  as?: HeadingLevel;
};

/** Shown when a page or a section could not load. It never shows a raw error message. */
export function ErrorState({
  title = "this page did not load",
  description = "Nothing you saved has been lost. Try again, and if it still does not load, come back in a few minutes.",
  onRetry,
  retryLabel = "try again",
  retryPending = false,
  action,
  reference,
  as
}: ErrorStateProps) {
  return (
    <StatePanel
      role="alert"
      as={as}
      title={title}
      description={description}
      action={
        onRetry || action ? (
          <>
            {onRetry ? (
              <PillButton type="button" fullWidth={false} onClick={onRetry} pending={retryPending} pendingLabel="trying">
                {retryLabel}
              </PillButton>
            ) : null}
            {action}
          </>
        ) : undefined
      }
      footnote={reference ? `If you contact us, quote reference ${reference}.` : undefined}
    />
  );
}

export type SignedOutStateProps = {
  /** The path to come back to after signing in, such as "/wardrobe". */
  next: string;
  title?: string;
  description?: ReactNode;
  as?: HeadingLevel;
};

/** Shown in place of a page that needs an account. */
export function SignedOutState({
  next,
  title = "sign in to see this page",
  description = "Your wardrobe is private to you. Sign in and you will come straight back here.",
  as = "h1"
}: SignedOutStateProps) {
  const query = `?next=${encodeURIComponent(next)}`;
  return (
    <StatePanel
      as={as}
      title={title}
      description={description}
      action={
        <>
          <PillLink fullWidth={false} href={`/sign-in${query}`}>
            sign in
          </PillLink>
          <PillLink fullWidth={false} variant="secondary" href={`/sign-up${query}`}>
            start a wardrobe
          </PillLink>
        </>
      }
    />
  );
}
