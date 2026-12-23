"use client";

import { useEffect, useState } from "react";
import { CutoutTile, EmptyState, HairlineListRow, Tag, formatAud } from "@/components/garderobe";
import type { WishlistCard } from "@/lib/domain/wishlist";
import { RemoveWishlistButton } from "./remove-wishlist-button";

export function WishlistList({ items }: { items: WishlistCard[] }) {
  const [visibleItems, setVisibleItems] = useState(items);

  useEffect(() => setVisibleItems(items), [items]);

  if (visibleItems.length === 0) {
    return (
      <EmptyState
        title="nothing on your wishlist yet"
        description="Paste a link to something you want, and see how many looks it would unlock before you buy it."
      />
    );
  }

  const mostUnlocks = Math.max(1, ...visibleItems.map((item) => item.unlockCount));

  return (
    <div>
      {visibleItems.map((item, index) => {
        const name = item.title ?? "untitled piece";
        return (
          <HairlineListRow
            key={item.id}
            last={index === visibleItems.length - 1}
            leading={<CutoutTile src={item.image_path} alt="" sizes="52px" />}
            title={name}
            meta={<UnlockNote item={item} mostUnlocks={mostUnlocks} />}
            trailing={<Price item={item} />}
          >
            <RemoveWishlistButton
              entryId={item.id}
              itemName={name}
              onRemoved={(entryId) =>
                setVisibleItems((current) => current.filter((candidate) => candidate.id !== entryId))
              }
            />
          </HairlineListRow>
        );
      })}
    </div>
  );
}

function UnlockNote({ item, mostUnlocks }: { item: WishlistCard; mostUnlocks: number }) {
  if (item.ownedSimilarCount > 0) return <Tag>you own {item.ownedSimilarCount} like this</Tag>;

  return (
    <span className="flex items-center gap-s8">
      <span aria-hidden="true" className="h-[3px] w-[70px] overflow-hidden rounded-pill bg-line-section">
        <span
          className="block h-full rounded-pill bg-oxblood"
          style={{ width: `${(item.unlockCount / mostUnlocks) * 100}%` }}
        />
      </span>
      <span>
        unlocks {item.unlockCount} look{item.unlockCount === 1 ? "" : "s"}
      </span>
    </span>
  );
}

function Price({ item }: { item: WishlistCard }) {
  if (item.price_cents === null) return <span className="text-meta text-ink-meta">no price yet</span>;

  const dropped = item.original_price_cents !== null && item.original_price_cents > item.price_cents;
  return (
    <>
      {formatAud(item.price_cents)}
      {dropped ? (
        <span className="block pt-s4 text-meta text-ink-meta">
          <span className="sr-only">down from </span>
          <s>{formatAud(item.original_price_cents as number)}</s>
        </span>
      ) : null}
    </>
  );
}
