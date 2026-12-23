"use client";

import { useState, type ReactNode } from "react";
import { SegmentedChips } from "../choice";
import { PageFrame, type TemplateElement } from "./frame";

export type MapListPageProps = {
  header: ReactNode;
  /** On a phone it is handed the switch between list and map, to put beside the result count. */
  filters?: (viewSwitch: ReactNode) => ReactNode;
  /** The map, which should fill its box. This template adds no map library. */
  map: ReactNode;
  /** Names the map, such as "map of pieces by suburb". */
  mapLabel: string;
  /** A sentence under the map on what its marks mean and how precise they are. */
  mapNote?: ReactNode;
  /** The same results as the map, in full. The map is never the only way to reach one. */
  children: ReactNode;
  /** An id for the list. Change it only when two of these share a page. */
  listId?: string;
  as?: TemplateElement;
};

type View = "list" | "map";

const VIEWS: { value: View; label: string }[] = [
  { value: "list", label: "list" },
  { value: "map", label: "map" }
];

/**
 * Pieces near a place. The list is the page, and the map beside it shows where
 * they are. A phone has no room beside the list, so it starts without the map
 * and has a switch that puts the map above the list.
 */
export function MapListPage({
  header,
  filters,
  map,
  mapLabel,
  mapNote,
  children,
  listId = "nearby-list",
  as
}: MapListPageProps) {
  const [view, setView] = useState<View>("list");

  const viewSwitch = (
    <div className="lg:hidden">
      <SegmentedChips legend="show as" hideLegend value={view} onChange={setView} options={VIEWS} />
    </div>
  );

  return (
    <PageFrame as={as}>
      {header}
      <div className={filters ? "pt-s20 md:pt-s32" : "pt-s14 lg:hidden"}>{filters ? filters(viewSwitch) : viewSwitch}</div>
      <div className="grid gap-s20 pt-s20 md:gap-s32 md:pt-s32 lg:grid-cols-12">
        <div className={`min-w-0 lg:order-last lg:col-span-4 ${view === "list" ? "max-lg:hidden" : ""}`}>
          <a
            href={`#${listId}`}
            className="sr-only focus:not-sr-only focus:mb-s8 focus:inline-block focus:text-body focus:underline"
          >
            skip the map and go to the list
          </a>
          <div className="lg:sticky lg:top-s32">
            <section
              aria-label={mapLabel}
              className="relative h-[56dvh] overflow-hidden rounded-tile bg-paper lg:h-[min(640px,calc(100dvh-120px))]"
            >
              {map}
            </section>
            {mapNote ? <p className="pt-s8 text-meta text-ink-meta">{mapNote}</p> : null}
          </div>
        </div>
        <div id={listId} tabIndex={-1} className="min-w-0 scroll-mt-s20 outline-none lg:col-span-8">
          {children}
        </div>
      </div>
    </PageFrame>
  );
}
