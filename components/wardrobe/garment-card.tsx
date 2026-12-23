"use client";

import { Check, Star, Trash2 } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import type { Route } from "next";
import { useState } from "react";
import { CutoutTile, Tag } from "@/components/garderobe";
import type { WardrobeAction } from "@/components/wardrobe/types";
import { useFavourite } from "@/components/wardrobe/use-favourite";
import { costPerWear } from "@/lib/domain/wardrobe/browse";
import { pieceName } from "@/lib/domain/wardrobe/insights";
import { isCentredCategory, unavailableReason } from "@/lib/domain/wardrobe/piece";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";
import { formatPrice } from "@/lib/ui/format-price";

const DeletePieceDialog = dynamic(() =>
  import("@/components/wardrobe/delete-piece-dialog").then((module) => module.DeletePieceDialog)
);

export type GarmentCardActions = {
  deleteAction: WardrobeAction;
  archiveAction: WardrobeAction;
  favouriteAction: WardrobeAction;
};

/** One piece in the wardrobe grid. In select mode a press chooses it instead of opening it. */
export function GarmentCard({
  garment,
  priority = false,
  actions,
  selection
}: {
  garment: GarmentListItem;
  /** Loads the photo early, for the first row only. */
  priority?: boolean;
  actions: GarmentCardActions;
  selection: { isSelected: boolean; toggle: () => void } | null;
}) {
  const [isNear, setIsNear] = useState(false);

  if (selection) {
    return (
      <button
        type="button"
        aria-pressed={selection.isSelected}
        onClick={selection.toggle}
        className="group/piece relative block w-full rounded-tile text-left"
      >
        <span
          aria-hidden="true"
          className={`absolute right-s8 top-s8 z-10 flex size-6 items-center justify-center rounded-full border ${
            selection.isSelected ? "border-oxblood bg-oxblood text-cream" : "border-line-control bg-cream"
          }`}
        >
          {selection.isSelected ? <Check size={14} strokeWidth={2} /> : null}
        </span>
        <PieceFace garment={garment} priority={priority} isSelected={selection.isSelected} />
      </button>
    );
  }

  return (
    <article className="group/card relative">
      <Link
        href={`/wardrobe/${garment.id}` as Route}
        // Every piece on screen would otherwise be fetched, so a piece is fetched when the pointer reaches it.
        prefetch={isNear ? null : false}
        onPointerEnter={() => setIsNear(true)}
        onFocus={() => setIsNear(true)}
        className="group/piece block rounded-tile"
      >
        <PieceFace garment={garment} priority={priority} />
      </Link>
      <CardActions garment={garment} actions={actions} />
    </article>
  );
}

function PieceFace({
  garment,
  priority,
  isSelected = false
}: {
  garment: GarmentListItem;
  priority: boolean;
  isSelected?: boolean;
}) {
  const unavailable = unavailableReason(garment);
  const perWear = costPerWear(garment);
  const wears = `${garment.wear_count} ${garment.wear_count === 1 ? "wear" : "wears"}`;

  return (
    <>
      <CutoutTile
        src={garment.preview_url}
        alt=""
        centre={isCentredCategory(garment.category)}
        dimmed={unavailable !== null}
        priority={priority}
        sizes="(min-width: 1280px) 14vw, (min-width: 768px) 22vw, 46vw"
        className={isSelected ? "outline-2 outline-oxblood" : ""}
      >
        {unavailable ? <Tag>{unavailable}</Tag> : null}
      </CutoutTile>
      <h2 className="pt-s8 text-body text-ink group-hover/piece:text-oxblood">{pieceName(garment)}</h2>
      <p className="pt-s4 text-meta text-ink-meta">
        {perWear === null ? wears : `${wears} · ${formatPrice(perWear, garment.purchase_currency)}`}
      </p>
    </>
  );
}

const ICON_BUTTON =
  "flex size-9 items-center justify-center rounded-full border border-line-section bg-cream hover:border-ink";

function CardActions({ garment, actions }: { garment: GarmentListItem; actions: GarmentCardActions }) {
  const [isDeleting, setIsDeleting] = useState(false);
  const { isFavourite, toggle } = useFavourite(garment, actions.favouriteAction);
  const name = pieceName(garment);
  const reveal = "opacity-0 group-hover/card:opacity-100 group-focus-within/card:opacity-100";

  return (
    <div className="absolute right-s8 top-s8 flex gap-s4">
      {/* A phone deletes from the piece's own page or in select mode, where a stray tap does less harm. */}
      <button
        type="button"
        aria-label={`delete ${name}`}
        onClick={() => setIsDeleting(true)}
        className={`${ICON_BUTTON} text-ink-meta hover:text-danger pointer-coarse:hidden ${reveal}`}
      >
        <Trash2 size={15} strokeWidth={1.5} aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label={`favourite ${name}`}
        aria-pressed={isFavourite}
        onClick={toggle}
        className={`${ICON_BUTTON} relative after:absolute after:-inset-1 pointer-coarse:border-transparent pointer-coarse:bg-cream/80 ${
          isFavourite ? "text-oxblood" : `text-ink-meta ${reveal} pointer-coarse:opacity-100`
        }`}
      >
        <Star size={15} strokeWidth={1.5} aria-hidden="true" fill={isFavourite ? "currentColor" : "none"} />
      </button>
      {isDeleting ? (
        <DeletePieceDialog
          garment={garment}
          onClose={() => setIsDeleting(false)}
          deleteAction={actions.deleteAction}
          archiveAction={actions.archiveAction}
        />
      ) : null}
    </div>
  );
}
