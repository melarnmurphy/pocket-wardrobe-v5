"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { parseBrowseUrl, writeBrowseUrl, type BrowseUrlState } from "@/lib/domain/wardrobe/browse-url";

/**
 * Keeps the address in step with the view, without asking the server to render the page again.
 *
 * window.history.replaceState is the supported way to do this, and useSearchParams reports each
 * change a little later. The view therefore remembers what it wrote: an address it did not write
 * came from a link or from back or forward, and only that is copied into the view. Otherwise a
 * late report of "?q=li" would overwrite a search that already says "linen".
 */
export function useBrowseUrl(view: BrowseUrlState, applyView: (view: BrowseUrlState) => void) {
  const searchParams = useSearchParams();
  const reportedQuery = searchParams.toString();
  const latestWrite = useRef(reportedQuery);
  const pendingWrites = useRef(new Set<string>());
  const viewKey = JSON.stringify(view);

  useEffect(() => {
    if (reportedQuery === latestWrite.current) {
      pendingWrites.current.clear();
    } else if (!pendingWrites.current.has(reportedQuery)) {
      pendingWrites.current.clear();
      latestWrite.current = reportedQuery;
      applyView(parseBrowseUrl(new URLSearchParams(reportedQuery)));
    }
    // applyView only calls state setters, so a new function on each render changes nothing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reportedQuery]);

  useEffect(() => {
    const nextQuery = writeBrowseUrl(latestWrite.current, JSON.parse(viewKey) as BrowseUrlState);
    if (nextQuery === latestWrite.current) return;

    const { pathname } = window.location;
    pendingWrites.current.add(nextQuery);
    latestWrite.current = nextQuery;
    window.history.replaceState(null, "", nextQuery ? `${pathname}?${nextQuery}` : pathname);
  }, [viewKey]);
}
