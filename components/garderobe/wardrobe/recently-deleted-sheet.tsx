"use client";

import { useRouter } from "next/navigation";
import { BottomSheet } from "@/components/garderobe/bottom-sheet";
import { FieldError } from "@/components/garderobe/field";
import { HairlineListRow } from "@/components/garderobe/hairline-list-row";
import { PillButton } from "@/components/garderobe/pill-button";
import type { WardrobeAction } from "@/components/wardrobe/types";
import { toastResult, useWardrobeAction } from "@/components/wardrobe/use-wardrobe-action";
import type { GarmentSummary } from "@/lib/domain/wardrobe/service";

type RecentlyDeletedSheetProps = {
  open: boolean;
  items: GarmentSummary[];
  onClose: () => void;
  restoreAction: WardrobeAction;
};

/** Pieces deleted in the last 30 days, each with a way back. */
export function RecentlyDeletedSheet({ open, items, onClose, restoreAction }: RecentlyDeletedSheetProps) {
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="recently deleted"
      description={items.length ? "Pieces stay here for 30 days with their wear history." : undefined}
    >
      {items.length ? (
        <ul>
          {items.map((item, index) => (
            <li key={item.id}>
              <DeletedPiece item={item} restoreAction={restoreAction} last={index === items.length - 1} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="pb-s14 text-body text-slate">Nothing recently deleted. A piece you delete waits here for 30 days.</p>
      )}
    </BottomSheet>
  );
}

function DeletedPiece({
  item,
  restoreAction,
  last
}: {
  item: GarmentSummary;
  restoreAction: WardrobeAction;
  last: boolean;
}) {
  const router = useRouter();
  const { run, isPending, error } = useWardrobeAction(restoreAction, (result) => {
    if (result.status !== "success") return;
    toastResult(result, "The piece is back in your wardrobe.");
    router.refresh();
  });

  return (
    <HairlineListRow
      last={last}
      title={item.title || item.category}
      meta={error ? <FieldError>{error}</FieldError> : undefined}
      trailing={
        <PillButton
          type="button"
          size="compact"
          variant="secondary"
          fullWidth={false}
          pending={isPending}
          onClick={() => run({ garment_id: item.id })}
        >
          restore
        </PillButton>
      }
    />
  );
}
