"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import {
  Chip,
  EmptyState,
  FieldError,
  FilterBar,
  ListingCard,
  PageHeader,
  PillButton,
  PillLink,
  SegmentedChips,
  formatAud
} from "@/components/garderobe";
import { CardGrid, MapListPage } from "@/components/garderobe/templates";
import type { NearbyResult } from "@/lib/backend/schemas";
import { showAppToast } from "@/lib/ui/app-toast";
import { updateRadiusAction } from "../actions";
import { ResaleTabs } from "../resale-tabs";
import { FilterPanel } from "./filter-panel";
import {
  LOOK_LIMIT,
  nearbyHref,
  RADIUS_VALUES,
  sameSuburb,
  SORT_VALUES,
  widerRadius,
  type NearbyFilters
} from "./filters";
import { useMoreListings } from "./use-more-listings";

// The map library is large, so it is downloaded on this page only and never on the server.
const SuburbMap = dynamic(() => import("./suburb-map"), { ssr: false });

/** Below this many results, a wider search is worth offering. */
const FEW_RESULTS = 6;
const SUBURBS_SHOWN = 6;

const SORT_OPTIONS = SORT_VALUES.map((value) => ({ value, label: value === "price" ? "lowest price" : value }));

const pieces = (count: number) => (count === 1 ? "1 piece" : `${count} pieces`);

export function NearbyScreen({ result, filters }: { result: NearbyResult; filters: NearbyFilters }) {
  const router = useRouter();
  const [searching, startSearch] = useTransition();
  const [chosen, setChosen] = useOptimistic(filters);
  const [panelOpen, setPanelOpen] = useState(false);
  const [allSuburbs, setAllSuburbs] = useState(false);

  const { centre, suburbs, total, radius_km: radiusKm } = result;
  const { listings, hasMore, loading, error, showMore } = useMoreListings(result, filters);
  // The counts cover every match, whichever suburb is chosen and however many are loaded.
  const everywhere = suburbs.reduce((sum, pin) => sum + pin.count, 0);
  const suburb = chosen.suburb;
  const isChosen = (name: string) => suburb !== null && sameSuburb(name, suburb);

  const apply = (next: NearbyFilters) => {
    setPanelOpen(false);
    startSearch(() => {
      setChosen(next);
      router.replace(nearbyHref(next), { scroll: false });
    });
  };

  const chooseSuburb = (next: string | null) => apply({ ...chosen, suburb: next });

  const applied = [
    chosen.category ? { label: chosen.category, without: { ...chosen, category: null } } : null,
    chosen.size ? { label: `size ${chosen.size}`, without: { ...chosen, size: null } } : null,
    chosen.maxPriceCents !== null
      ? { label: `up to ${formatAud(chosen.maxPriceCents)}`, without: { ...chosen, maxPriceCents: null } }
      : null
  ].filter((filter) => filter !== null);
  const withoutNarrowing = { ...chosen, category: null, size: null, maxPriceCents: null };

  const wider = widerRadius(radiusKm);
  const widen = wider ? () => apply({ ...chosen, radiusKm: wider, suburb: null }) : null;
  const place = centre?.suburb.toLowerCase() ?? "you";
  const visibleSuburbs = allSuburbs ? suburbs : suburbs.slice(0, SUBURBS_SHOWN);
  const chosenPin = suburbs.find((pin) => isChosen(pin.name));
  const suburbChips = chosenPin && !visibleSuburbs.includes(chosenPin) ? [...visibleSuburbs, chosenPin] : visibleSuburbs;

  const rememberDistance = async () => {
    const saved = await updateRadiusAction(radiusKm);
    showAppToast(
      saved.status === "success"
        ? { message: `nearby will start at ${radiusKm} km` }
        : { message: saved.message, tone: "error" }
    );
  };

  return (
    <>
      <MapListPage
        header={
          <>
            <ResaleTabs />
            <PageHeader
              title="nearby"
              summary={
                <>
                  {pieces(everywhere)} within {radiusKm} km of {place}.
                  <span className="max-md:hidden"> You meet the seller and pay in person.</span>
                </>
              }
              actions={
                <PillLink href="/wardrobe" size="compact" variant="secondary" fullWidth={false} className="max-md:hidden">
                  sell a piece
                </PillLink>
              }
            />
          </>
        }
        filters={(viewSwitch) => (
          <div className="flex flex-col gap-s14">
            <FilterBar
              label="filter nearby pieces"
              result={searching ? "looking" : total > listings.length ? `showing ${listings.length} of ${total}` : pieces(total)}
              reset={
                <div className="flex items-center gap-s8">
                  {applied.length && total ? (
                    <Chip type="button" variant="add" onClick={() => apply(withoutNarrowing)}>
                      clear
                    </Chip>
                  ) : null}
                  {viewSwitch}
                </div>
              }
            >
              <SegmentedChips
                legend="distance"
                hideLegend
                value={String(chosen.radiusKm ?? radiusKm)}
                onChange={(value) => apply({ ...chosen, radiusKm: Number(value) })}
                options={RADIUS_VALUES.map((value) => ({ value: String(value), label: `${value} km` }))}
              />
              {applied.map((filter) => (
                <Chip
                  key={filter.label}
                  type="button"
                  variant="applied"
                  aria-label={`remove the filter ${filter.label}`}
                  onClick={() => apply(filter.without)}
                >
                  {filter.label} ×
                </Chip>
              ))}
              <Chip type="button" variant="add" onClick={() => setPanelOpen(true)}>
                + more filters
              </Chip>
            </FilterBar>
            <div className="max-lg:hidden">
              <SegmentedChips
                legend="sort by"
                hideLegend
                value={chosen.sort}
                onChange={(sort) => apply({ ...chosen, sort })}
                options={SORT_OPTIONS}
              />
            </div>
          </div>
        )}
        map={
          centre ? <SuburbMap pins={suburbs} centre={centre} selected={chosenPin?.name ?? null} onSelect={chooseSuburb} /> : null
        }
        mapLabel="map of pieces by suburb"
        mapNote="Each mark is the middle of a suburb: suburb only, never an address."
      >
        <div aria-busy={searching || undefined} className={`transition-opacity ${searching ? "opacity-60" : ""}`}>
          {total === 0 ? (
            <EmptyState
              title={applied.length ? "nothing matches yet" : "nothing listed here yet"}
              description={
                applied.length
                  ? `No piece within ${radiusKm} km of ${place} fits those filters today.`
                  : `Nobody within ${radiusKm} km of ${place} has listed a piece yet. Yours could be the first.`
              }
              action={
                <>
                  {widen ? (
                    <PillButton type="button" fullWidth={false} onClick={widen}>
                      look within {wider} km
                    </PillButton>
                  ) : null}
                  {applied.length ? (
                    <PillButton
                      type="button"
                      fullWidth={false}
                      variant="secondary"
                      onClick={() => apply(withoutNarrowing)}
                    >
                      clear filters
                    </PillButton>
                  ) : null}
                </>
              }
            />
          ) : (
            <>
              <div className="flex flex-col gap-s14 pb-s20">
                {/* On a phone the pressed chip already says this. */}
                <h2 className="text-section text-ink max-md:sr-only">
                  {suburb ? `in ${suburb.toLowerCase()}` : "all suburbs"}
                </h2>
                {suburbs.length > 1 || suburb ? (
                  <div role="group" aria-label="choose a suburb"
                    className="flex scroll-row gap-s8 md:flex-wrap"
                  >
                    <Chip type="button" className="shrink-0" pressed={suburb === null} onClick={() => chooseSuburb(null)}>
                      all {everywhere}
                    </Chip>
                    {suburbChips.map((pin) => (
                      <Chip
                        key={pin.name}
                        type="button"
                        pressed={isChosen(pin.name)}
                        className="shrink-0"
                        onClick={() => chooseSuburb(isChosen(pin.name) ? null : pin.name)}
                      >
                        {pin.name.toLowerCase()} {pin.count}
                      </Chip>
                    ))}
                    {suburbs.length > suburbChips.length ? (
                      <Chip type="button" variant="add" className="shrink-0" onClick={() => setAllSuburbs(true)}>
                        + {suburbs.length - suburbChips.length} more
                      </Chip>
                    ) : null}
                  </div>
                ) : null}
              </div>
              {chosen.sort === "finishes a look" ? (
                <p className="pb-s20 text-body text-slate">
                  {total > LOOK_LIMIT
                    ? `This ranks the closest ${LOOK_LIMIT} pieces by how many looks each one finishes with your wardrobe.`
                    : "The pieces that finish the most looks with your wardrobe come first."}
                </p>
              ) : null}
              <CardGrid columns={3}>
                {listings.map((listing, index) => (
                  <ListingCard
                    key={listing.id}
                    href={`/local/${listing.id}`}
                    title={listing.title.toLowerCase()}
                    askCents={listing.ask_cents}
                    photoUrl={listing.photo_urls[0] ?? null}
                    photoAlt=""
                    suburb={listing.suburb.toLowerCase()}
                    distanceKm={listing.distance_km}
                    size={listing.size}
                    condition={listing.condition}
                    wearCount={listing.wear_count}
                    centrePhoto={["shoes", "bags"].includes(listing.category)}
                    priority={index < 2}
                  />
                ))}
              </CardGrid>
              {hasMore ? (
                <div className="flex flex-col items-center gap-s14 pt-s46">
                  <PillButton
                    type="button"
                    size="compact"
                    variant="secondary"
                    fullWidth={false}
                    pending={loading}
                    pendingLabel="loading"
                    onClick={() => void showMore()}
                  >
                    show more
                  </PillButton>
                  {error ? <FieldError>{error}</FieldError> : null}
                </div>
              ) : null}
              {widen && total < FEW_RESULTS ? (
                <div className="mt-s46 flex flex-wrap items-center justify-between gap-s20 border-t border-line-section pt-s20">
                  <p className="text-body text-slate">
                    That is everything {suburb ? `in ${suburb.toLowerCase()}` : `within ${radiusKm} km`}. A little further out may have more.
                  </p>
                  <PillButton type="button" size="compact" variant="secondary" fullWidth={false} onClick={widen}>
                    look within {wider} km
                  </PillButton>
                </div>
              ) : null}
            </>
          )}
          {filters.radiusKm !== null ? (
            <button
              type="button"
              onClick={rememberDistance}
              className="mt-s32 min-h-8 rounded-control text-meta text-ink-meta underline underline-offset-4 hover:text-oxblood pointer-coarse:min-h-11"
            >
              always start at {radiusKm} km
            </button>
          ) : null}
        </div>
      </MapListPage>
      <FilterPanel open={panelOpen} filters={chosen} sortOptions={SORT_OPTIONS} onClose={() => setPanelOpen(false)} onApply={apply} />
    </>
  );
}
