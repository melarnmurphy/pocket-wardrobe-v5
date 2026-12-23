"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const CHECK_EVERY_MS = 2500;

/** Refreshes the page each time another photo has been read, until all of them have. */
export function useBatchProgress(batchId: string, isReading: boolean, doneCount: number) {
  const router = useRouter();

  useEffect(() => {
    if (!isReading) return;
    let isCurrent = true;

    const timer = window.setInterval(async () => {
      if (document.hidden) return;
      try {
        const response = await fetch(`/api/pipeline/batch/${batchId}`, { cache: "no-store" });
        if (!response.ok || !isCurrent) return;
        const batch = (await response.json()) as { done_count: number; status: string };
        if (isCurrent && (batch.done_count !== doneCount || batch.status !== "running")) router.refresh();
      } catch {
        // The next check tries again.
      }
    }, CHECK_EVERY_MS);

    return () => {
      isCurrent = false;
      window.clearInterval(timer);
    };
  }, [batchId, isReading, doneCount, router]);
}
