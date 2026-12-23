"use client";

import { useEffect } from "react";

/**
 * Fetches code for dialogs once the page has settled, so the first press opens one
 * straight away. Pass a stable function, such as one declared outside the component.
 */
export function useIdlePreload(load: () => Promise<unknown>) {
  useEffect(() => {
    const run = () => {
      // A failed preload is retried by the press that opens the dialog.
      load().catch(() => undefined);
    };

    if (typeof window.requestIdleCallback === "function") {
      const handle = window.requestIdleCallback(run, { timeout: 3000 });
      return () => window.cancelIdleCallback(handle);
    }

    const timer = window.setTimeout(run, 1200);
    return () => window.clearTimeout(timer);
  }, [load]);
}
