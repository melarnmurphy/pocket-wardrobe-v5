"use client";

import { useState } from "react";
import type { ActionResult } from "./action-result";

type Page<Item> = { listings: Item[]; nextOffset: number | null };
type Extra<Item> = Page<Item> & { firstPage: string };

/**
 * What "show more" has loaded for the last list, held outside the component.
 * Coming back from a listing then finds the page at its full height, which lets
 * the browser return to the same place.
 */
let remembered: Extra<{ id: string }> | null = null;

/** A listing can move between pages when others are added, so each is kept once. */
function withoutRepeats<Item extends { id: string }>(listings: Item[]): Item[] {
  return [...new Map(listings.map((listing) => [listing.id, listing])).values()];
}

/** `firstPage` names the list and its first page, so a list that has changed starts again from one page. */
export function useMorePages<Item extends { id: string }>(
  firstPage: string,
  first: Page<Item>,
  load: (offset: number) => Promise<ActionResult<Page<Item>>>
) {
  const [extra, setExtra] = useState(() => remembered as Extra<Item> | null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ firstPage: string; message: string } | null>(null);

  const current = extra?.firstPage === firstPage ? extra : null;
  const nextOffset = current ? current.nextOffset : first.nextOffset;

  const showMore = async () => {
    if (nextOffset === null || loading) return;
    setLoading(true);
    setError(null);
    const page = await load(nextOffset).catch(() => null);
    setLoading(false);
    if (page?.status !== "success") {
      setError({ firstPage, message: page?.message ?? "We could not load more pieces. Try again." });
      return;
    }
    const next = {
      firstPage,
      listings: withoutRepeats([...(current?.listings ?? []), ...page.listings]),
      nextOffset: page.nextOffset
    };
    remembered = next;
    setExtra(next);
  };

  return {
    listings: withoutRepeats([...first.listings, ...(current?.listings ?? [])]),
    hasMore: nextOffset !== null,
    loading,
    error: error?.firstPage === firstPage ? error.message : null,
    showMore
  };
}
