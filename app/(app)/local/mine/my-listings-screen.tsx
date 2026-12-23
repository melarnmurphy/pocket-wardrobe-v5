"use client";

import { ResaleTabs } from "../resale-tabs";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";
import {
  CutoutTile,
  EmptyState,
  FieldError,
  FilterBar,
  HairlineListRow,
  PageHeader,
  PillButton,
  PillLink,
  SegmentedChips,
  Tag,
  formatAud
} from "@/components/garderobe";
import { ListPage } from "@/components/garderobe/templates";
import type { MyListing, MyListings } from "@/lib/backend/schemas";
import { showMoreMineAction } from "../actions";
import { useMorePages } from "../use-more-pages";
import { SHELF_VALUES, shelfOf, toMineQuery, type Shelf } from "./shelves";

const NOTHING: Record<Shelf, { title: string; description: string }> = {
  all: {
    title: "nothing listed yet",
    description: "Open a piece in your wardrobe that you no longer wear, and put it up for someone nearby."
  },
  live: { title: "nothing is up for sale", description: "A piece you have stopped wearing could suit someone close by." },
  held: { title: "nothing is being held", description: "A piece is held here once you accept an offer or agree on a handover." },
  sold: { title: "nothing sold yet", description: "Each piece you hand over is kept here, with what you sold it for." },
  "taken down": { title: "nothing taken down", description: "Listings that come down stay here, and you can list most of them again." }
};

const TONE = { sold: "positive", held: "highlight", live: "neutral", "taken down": "neutral", all: "neutral" } as const;

/** What the listing is worth now: the sale, the price agreed for it, or the price asked. */
function describePrice(listing: MyListing): string {
  if (listing.sold_for_cents !== null) return `sold for ${formatAud(listing.sold_for_cents)}`;
  if (listing.agreed_price_cents !== null) return `${formatAud(listing.agreed_price_cents)} agreed`;
  return formatAud(listing.ask_cents);
}

export function MyListingsScreen({ result, shelf }: { result: MyListings; shelf: Shelf }) {
  const router = useRouter();
  const [searching, startSearch] = useTransition();
  const [chosen, setChosen] = useOptimistic(shelf);
  const { listings, hasMore, loading, error, showMore } = useMorePages(
    JSON.stringify(["mine", shelf, result.total, result.listings.map(({ id }) => id)]),
    { listings: result.listings, nextOffset: result.next_offset },
    (offset) => showMoreMineAction(toMineQuery(shelf, offset))
  );
  const { total } = result;

  const choose = (next: Shelf) =>
    startSearch(() => {
      setChosen(next);
      const address = next === "all" ? "/local/mine" : `/local/mine?${new URLSearchParams({ show: next })}`;
      router.replace(address as Route, { scroll: false });
    });

  return (
    <ListPage
      header={
        <>
          <ResaleTabs />
          <PageHeader
          title="my listings"
          summary="Open one to edit it, answer a buyer or take it down."
          actions={
            total ? (
              <PillLink href="/wardrobe" size="compact" fullWidth={false}>
                sell a piece
              </PillLink>
            ) : undefined
          }
          />
        </>
      }
      filters={
        <FilterBar
          label="filter my listings"
          result={
            searching
              ? "looking"
              : total > listings.length
                ? `showing ${listings.length} of ${total}`
                : `${total} ${total === 1 ? "listing" : "listings"}`
          }
        >
          <SegmentedChips
            legend="show"
            hideLegend
            value={chosen}
            onChange={choose}
            options={SHELF_VALUES.map((value) => ({ value, label: value }))}
          />
        </FilterBar>
      }
      footer={
        hasMore ? (
          <div className="flex flex-col items-center gap-s14">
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
        ) : undefined
      }
    >
      <div aria-busy={searching || undefined} className={`transition-opacity ${searching ? "opacity-60" : ""}`}>
        {listings.length ? (
          <ul>
            {listings.map((listing, index) => {
              const state = shelfOf(listing.status);
              return (
                <li key={listing.id}>
                  <HairlineListRow
                    href={`/local/${listing.id}`}
                    last={index === listings.length - 1}
                    leading={
                      <CutoutTile
                        src={listing.photo_urls[0] ?? null}
                        alt=""
                        dimmed={state === "sold" || state === "taken down"}
                        sizes="52px"
                      />
                    }
                    title={listing.title.toLowerCase()}
                    meta={
                      listing.removed_after_report
                        ? "Garderobe took this down after a report, so it cannot be listed again."
                        : [describePrice(listing), listing.size ? `size ${listing.size}` : null, listing.suburb.toLowerCase()]
                            .filter(Boolean)
                            .join(" · ")
                    }
                    trailing={<Tag tone={TONE[state]}>{state === "all" ? listing.status : state}</Tag>}
                  />
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            {...NOTHING[shelf]}
            action={
              <PillLink href="/wardrobe" fullWidth={false}>
                sell a piece
              </PillLink>
            }
          />
        )}
      </div>
    </ListPage>
  );
}
