"use client";

import { Chip, FilterBar, TextLink } from "@/components/garderobe";
import { FilterChip, SortChip } from "@/components/wardrobe/chip-menu";
import type { WardrobeCollection } from "@/components/wardrobe/types";
import type { WardrobeView } from "@/components/wardrobe/use-wardrobe-view";
import { hasActiveFilters } from "@/lib/domain/wardrobe/browse";
import { canonicalWardrobeColours } from "@/lib/domain/wardrobe/colours";
import { readableLabel, SEASONS } from "@/lib/domain/wardrobe/piece";
import { distinctValues } from "@/lib/domain/wardrobe/piece-picker";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";
import { useMemo } from "react";

const SORT_OPTIONS = [
  { value: "newest", label: "newest" },
  { value: "least_worn", label: "least worn" },
  { value: "most_worn", label: "most worn" },
  { value: "neglected", label: "neglected" },
  { value: "favourites", label: "favourites" },
  { value: "cost_asc", label: "lowest per wear" },
  { value: "cost_desc", label: "highest per wear" },
  { value: "price_desc", label: "highest price" }
];

const toOptions = (values: readonly string[]) =>
  values.map((value) => ({ value, label: readableLabel(value) }));
const SEASON_OPTIONS = toOptions(SEASONS);
const COLOUR_OPTIONS = toOptions(canonicalWardrobeColours.map((colour) => colour.family));

/** Narrows and orders the grid. Every choice shows as a chip that can be taken off again. */
export function WardrobeFilters({
  view,
  garments,
  collections,
  onManageCollection,
  onSelect
}: {
  view: WardrobeView;
  garments: GarmentListItem[];
  collections: WardrobeCollection[];
  onManageCollection: (collection: WardrobeCollection) => void;
  /** Starts select mode. Left out while it is already on. */
  onSelect?: () => void;
}) {
  const { filters, setFilter, sortBy, setSortBy } = view;
  const types = useMemo(() => toOptions(distinctValues(garments.map((garment) => garment.category))), [garments]);
  const fabrics = useMemo(() => toOptions(distinctValues(garments.map((garment) => garment.material))), [garments]);
  const collection = collections.find((entry) => entry.id === filters.collection);

  return (
    <FilterBar
      label="filter the wardrobe"
      result={`showing ${view.shown.length}`}
      reset={
        <div className="flex items-center gap-s20">
          {collection ? (
            <TextLink type="button" className="h-8! pointer-coarse:h-11!" onClick={() => onManageCollection(collection)}>
              edit collection
            </TextLink>
          ) : null}
          {hasActiveFilters(filters) ? (
            <TextLink type="button" className="h-8! pointer-coarse:h-11!" onClick={view.resetFilters}>
              reset
            </TextLink>
          ) : null}
          {onSelect ? (
            <TextLink type="button" className="h-8! pointer-coarse:h-11!" onClick={onSelect}>
              select
            </TextLink>
          ) : null}
        </div>
      }
    >
      <SortChip value={sortBy} onChange={setSortBy} options={SORT_OPTIONS} />
      <Chip
        type="button"
        pressed={filters.availability === "wearable"}
        onClick={() => setFilter("availability", filters.availability === "wearable" ? "all" : "wearable")}
      >
        wearable now
      </Chip>
      <Chip
        type="button"
        pressed={filters.favouritesOnly}
        onClick={() => setFilter("favouritesOnly", !filters.favouritesOnly)}
      >
        favourites
      </Chip>
      <FilterChip label="type" value={filters.type} onChange={(value) => setFilter("type", value)} options={types} />
      <FilterChip
        label="colour"
        value={filters.colour}
        onChange={(value) => setFilter("colour", value)}
        options={COLOUR_OPTIONS}
      />
      <FilterChip
        label="season"
        value={filters.season}
        onChange={(value) => setFilter("season", value)}
        options={SEASON_OPTIONS}
      />
      {fabrics.length ? (
        <FilterChip
          label="fabric"
          value={filters.fabric}
          onChange={(value) => setFilter("fabric", value)}
          options={fabrics}
        />
      ) : null}
      {collections.length ? (
        <FilterChip
          label="collection"
          value={filters.collection}
          onChange={(value) => setFilter("collection", value)}
          options={collections.map((entry) => ({ value: entry.id, label: entry.name }))}
        />
      ) : null}
    </FilterBar>
  );
}
