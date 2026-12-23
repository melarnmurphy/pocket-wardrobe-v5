"use client";

import { useEffect, useState } from "react";
import { PriceGuide } from "@/components/garderobe";
import type { Condition, PriceGuide as Guide } from "@/lib/backend/schemas";
import { getPriceGuideAction } from "../../actions";

const TYPING_PAUSE_MS = 400;

type Shown = { guide: Guide; askCents: number | null };

/**
 * The price guide for what is on the form now. It waits for a pause in the
 * typing and keeps the last answer in view until the next one arrives, so the
 * price field never waits for it.
 */
export function LivePriceGuide({
  garmentId,
  condition,
  askCents,
  paused
}: {
  garmentId: string;
  condition: Condition | null;
  askCents: number | null;
  /** True while the listing is being sent, which should not queue behind this. */
  paused: boolean;
}) {
  const [shown, setShown] = useState<Shown | null>(null);
  const [state, setState] = useState<"waiting" | "ready" | "failed">("waiting");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (paused) return;
    let current = true;
    const timer = setTimeout(async () => {
      setState("waiting");
      const result = await getPriceGuideAction({
        garment_id: garmentId,
        condition: condition ?? undefined,
        ask_cents: askCents ?? undefined
      }).catch(() => null);
      if (!current) return;
      if (result?.status === "success") {
        setShown({ guide: result.guide, askCents });
        setState("ready");
      } else {
        setState("failed");
      }
    }, attempt || askCents !== null ? TYPING_PAUSE_MS : 0);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [garmentId, condition, askCents, paused, attempt]);

  if (state === "failed") {
    return (
      <div className="border-y border-line-section py-s20">
        <p className="text-body text-slate">The price guide could not be reached. You can still list your piece without it.</p>
        <button
          type="button"
          onClick={() => setAttempt((count) => count + 1)}
          className="min-h-8 rounded-control text-body font-medium text-oxblood underline underline-offset-4 pointer-coarse:min-h-11"
        >
          try the guide again
        </button>
      </div>
    );
  }
  if (!shown) {
    return <p className="border-y border-line-section py-s20 text-body text-slate">Looking at what similar pieces go for.</p>;
  }
  return <PriceGuide audience="seller" as="h2" guide={shown.guide} askCents={shown.askCents} pending={state === "waiting"} />;
}
