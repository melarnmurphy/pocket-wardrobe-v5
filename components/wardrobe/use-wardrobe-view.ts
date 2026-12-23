"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useDeferredValue, useMemo, useState } from "react";
import type { WardrobeCollection } from "@/components/wardrobe/types";
import { useBrowseUrl } from "@/components/wardrobe/use-browse-url";
import {
  DEFAULT_WARDROBE_FILTERS,
  filterGarments,
  sortGarments,
  type WardrobeFilters
} from "@/lib/domain/wardrobe/browse";
import { parseBrowseUrl, type CreateSource } from "@/lib/domain/wardrobe/browse-url";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";

/** What the wardrobe shows: its filters, its order, and which panel is open. The address follows it. */
export function useWardrobeView(garments: GarmentListItem[], collections: WardrobeCollection[]) {
  const searchParams = useSearchParams();
  // The address is read here rather than passed down by the server page, because going back
  // restores the page's earlier server response together with the latest address.
  const [initial] = useState(() => parseBrowseUrl(searchParams));
  const [openGarmentId, setOpenGarmentId] = useState(initial.garmentId);
  const [isAdding, setIsAdding] = useState(initial.isCreateOpen);
  const [addSource, setAddSource] = useState<CreateSource>(initial.createSource ?? "manual");
  const [sortBy, setSortBy] = useState(initial.sortBy);
  const [filters, setFilters] = useState<WardrobeFilters>({
    ...DEFAULT_WARDROBE_FILTERS,
    query: initial.query,
    occasion: initial.occasion,
    type: initial.type,
    season: initial.season,
    colour: initial.colour,
    favouritesOnly: initial.favouritesOnly
  });
  const deferredFilters = useDeferredValue(filters);

  useBrowseUrl(
    {
      query: filters.query,
      occasion: filters.occasion,
      type: filters.type,
      season: filters.season,
      colour: filters.colour,
      favouritesOnly: filters.favouritesOnly,
      sortBy,
      garmentId: openGarmentId,
      isCreateOpen: isAdding,
      createSource: addSource
    },
    (view) => {
      setFilters((current) => ({
        ...current,
        query: view.query,
        occasion: view.occasion,
        type: view.type,
        season: view.season,
        colour: view.colour,
        favouritesOnly: view.favouritesOnly
      }));
      setSortBy(view.sortBy);
      setOpenGarmentId(view.garmentId);
      setIsAdding(view.isCreateOpen);
      setAddSource(view.createSource ?? "manual");
    }
  );

  const shown = useMemo(
    () => sortGarments(filterGarments(garments, deferredFilters, collections), sortBy),
    [garments, deferredFilters, collections, sortBy]
  );
  const openGarment = useMemo(
    () => garments.find((garment) => garment.id === openGarmentId) ?? null,
    [garments, openGarmentId]
  );

  return {
    filters,
    setFilter: <K extends keyof WardrobeFilters>(key: K, value: WardrobeFilters[K]) =>
      setFilters((current) => ({ ...current, [key]: value })),
    resetFilters: () => setFilters(DEFAULT_WARDROBE_FILTERS),
    sortBy,
    setSortBy,
    shown,
    openGarment,
    openGarmentId,
    openPiece: setOpenGarmentId,
    closePiece: useCallback(() => setOpenGarmentId(null), []),
    isAdding,
    closeAdding: useCallback(() => setIsAdding(false), []),
    addSource,
    setAddSource
  };
}

export type WardrobeView = ReturnType<typeof useWardrobeView>;
