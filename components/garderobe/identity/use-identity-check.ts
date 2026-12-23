"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { IdentityCheck } from "@/lib/backend/schemas";

/** Seven questions over about 40 seconds, further apart each time. Then the person decides when to ask. */
export const POLL_DELAYS_MS = [1_000, 2_000, 3_000, 5_000, 8_000, 10_000, 12_000];

/**
 * Follows a check while Stripe decides. The answer changes in place, so the page
 * never reloads. Arriving with a pending check starts the questions again, which
 * covers the return from Stripe and any later visit.
 */
export function useIdentityCheck(initial: IdentityCheck, read: () => Promise<IdentityCheck | null>) {
  const [check, setCheck] = useState(initial);
  const [asked, setAsked] = useState(0);
  const isPending = check.available && check.status === "pending";
  const isPolling = isPending && asked < POLL_DELAYS_MS.length;

  /** Resolves to null, and keeps what is on the screen, when the answer cannot be read. */
  async function refresh() {
    const next = await read().catch(() => null);
    if (next) setCheck(next);
    return next;
  }

  const ask = useEffectEvent(() => read().catch(() => null));

  useEffect(() => {
    if (!isPolling) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const next = await ask();
      // The check may have been removed while this answer was on its way.
      if (cancelled) return;
      if (next) setCheck(next);
      setAsked((count) => count + 1);
    }, POLL_DELAYS_MS[asked]);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isPolling, asked]);

  /** Shows a check that the API has just removed as gone, without asking again. */
  function clear() {
    setCheck((current) => ({ ...current, status: "none", failure_reason: null, checked_on: null }));
  }

  return { check, isPolling, refresh, clear };
}
