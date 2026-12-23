"use client";

import { useState } from "react";
import { followTrendAction, unfollowTrendAction } from "@/app/trends/actions";
import { FieldError, PillButton } from "@/components/garderobe";

export function FollowTrendButton({
  trendSignalId,
  initiallyFollowed
}: {
  trendSignalId: string;
  initiallyFollowed: boolean;
}) {
  const [followed, setFollowed] = useState(initiallyFollowed);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setIsPending(true);
    setError(null);
    const result = followed ? await unfollowTrendAction(trendSignalId) : await followTrendAction(trendSignalId);
    setIsPending(false);

    if (result.status === "error") {
      setError(result.message);
      return;
    }

    setFollowed(!followed);
  }

  return (
    <div className="flex flex-col items-start gap-s8">
      <PillButton
        type="button"
        size="compact"
        fullWidth={false}
        variant={followed ? "secondary" : "primary"}
        onClick={toggle}
        pending={isPending}
        pendingLabel="saving"
      >
        {followed ? "stop following" : "follow this trend"}
      </PillButton>
      {followed ? <p className="text-meta text-ink-meta">You are following this, and will hear when it fades.</p> : null}
      {error ? <FieldError>{error}</FieldError> : null}
    </div>
  );
}
