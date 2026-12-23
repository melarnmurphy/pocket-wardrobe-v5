"use client";

import { Suspense, useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

const SHOW_AFTER_MS = 200;
const GIVE_UP_AFTER_MS = 10_000;

/**
 * A thin bar for links that change only the query string, such as a filter.
 * Those keep the current page on screen while the server works, so nothing
 * else says that the click registered. A link to another page already shows
 * that page's skeleton, and two indicators at once would be noise.
 */
export function NavigationProgress() {
  // Reading search parameters without this boundary would stop pages being static.
  return (
    <Suspense fallback={null}>
      <QueryNavigationProgress />
    </Suspense>
  );
}

function QueryNavigationProgress() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const location = `${pathname}?${search}`;
  /** The location that was left behind, so that arriving anywhere else ends the wait. */
  const [leaving, setLeaving] = useState<string | null>(null);

  useEffect(() => {
    let showTimer: number | undefined;
    let giveUpTimer: number | undefined;

    function handleClick(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }

      const target = event.target instanceof Element ? event.target.closest("a") : null;
      if (!target?.href || target.target === "_blank" || target.hasAttribute("download")) return;

      const url = new URL(target.href, window.location.href);
      window.clearTimeout(showTimer);
      window.clearTimeout(giveUpTimer);
      if (url.origin !== window.location.origin) return;
      if (url.pathname !== window.location.pathname || url.search === window.location.search) return;

      showTimer = window.setTimeout(() => setLeaving(location), SHOW_AFTER_MS);
      giveUpTimer = window.setTimeout(() => setLeaving(null), GIVE_UP_AFTER_MS);
    }

    document.addEventListener("click", handleClick, true);
    return () => {
      document.removeEventListener("click", handleClick, true);
      window.clearTimeout(showTimer);
      window.clearTimeout(giveUpTimer);
    };
  }, [location]);

  if (leaving !== location) return null;

  return (
    <div
      aria-label="Loading"
      role="status"
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[2px] overflow-hidden bg-[rgba(123,31,46,.16)]"
    >
      <div className="h-full w-1/3 animate-[navigation-progress_1.1s_ease-in-out_infinite] bg-[var(--oxblood)]" />
    </div>
  );
}
