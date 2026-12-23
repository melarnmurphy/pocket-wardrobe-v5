"use client";

import Image from "next/image";
import { CutoutTile } from "@/components/garderobe";
import { sourceLabel } from "@/components/lookbook-labels";
import type { LookbookListItem } from "@/lib/domain/lookbook/service";

/** One reference on the board. Pressing it opens the reference beside the board. */
export function LookbookEntryCard({ entry, onOpen }: { entry: LookbookListItem; onOpen: () => void }) {
  const linkedCount = entry.items.length;

  return (
    <button type="button" onClick={onOpen} className="group block w-full self-start text-left">
      <LookbookPicture entry={entry} sizes="(min-width: 1024px) 280px, 50vw" />
      <span className="block pt-s8 text-item text-ink group-hover:text-oxblood">
        {entry.title || "untitled reference"}
      </span>
      <span className="block pt-s4 text-meta text-ink-meta">
        {[
          entry.aesthetic_tags.slice(0, 2).join(", ") || sourceLabel(entry.source_type),
          linkedCount ? `${linkedCount} piece${linkedCount === 1 ? "" : "s"} linked` : null
        ]
          .filter(Boolean)
          .join(" · ")}
      </span>
    </button>
  );
}

/** A reference is a photo and not a cut-out, so it fills its frame. */
export function LookbookPicture({ entry, sizes }: { entry: LookbookListItem; sizes: string }) {
  if (!entry.preview_url) return <CutoutTile src={null} alt="" />;
  return (
    <span className="relative block aspect-[.78] overflow-hidden rounded-tile bg-paper">
      <Image src={entry.preview_url} alt="" fill unoptimized sizes={sizes} className="object-cover" />
    </span>
  );
}
