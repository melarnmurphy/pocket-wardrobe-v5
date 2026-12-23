"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Dialog } from "@/components/garderobe";
import { UsedElsewhereDialog } from "@/components/garderobe/wardrobe/used-elsewhere-dialog";
import type { WardrobeAction } from "@/components/wardrobe/types";
import { toastResult, useWardrobeAction } from "@/components/wardrobe/use-wardrobe-action";
import { pieceName } from "@/lib/domain/wardrobe/insights";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";
import { showAppToast } from "@/lib/ui/app-toast";

/**
 * Asks before deleting a piece. A piece in a saved look cannot be deleted, so the
 * question then becomes whether to archive it.
 */
export function DeletePieceDialog({
  garment,
  onClose,
  onGone,
  deleteAction,
  archiveAction
}: {
  garment: GarmentListItem;
  onClose: () => void;
  /** Called once the piece has left the wardrobe. */
  onGone?: () => void;
  deleteAction: WardrobeAction;
  archiveAction: WardrobeAction;
}) {
  const router = useRouter();
  const [lookCount, setLookCount] = useState<number | null>(null);

  const deletion = useWardrobeAction(deleteAction, (result) => {
    if (result.status === "blocked" && !result.blocked?.activeListingId) {
      setLookCount(result.blocked?.activeOutfitCount ?? 0);
      return;
    }
    if (result.status === "blocked") {
      // Archiving is refused for a listed piece too, so offering it would not help.
      showAppToast({ message: result.message ?? "This piece is listed for sale.", tone: "error" });
    } else {
      toastResult(result, "The piece is deleted.");
    }
    onClose();
    if (result.status === "success") onGone?.();
  });

  const archiving = useWardrobeAction(archiveAction, (result) => {
    toastResult(result, "The piece is archived.");
    onClose();
    if (result.status === "success") {
      onGone?.();
      router.refresh();
    }
  });

  const name = pieceName(garment);

  if (lookCount !== null) {
    return (
      <UsedElsewhereDialog
        open
        activeOutfitCount={lookCount}
        hasActiveListing={false}
        onClose={onClose}
        pending={archiving.isPending}
        onArchiveInstead={() => archiving.run({ garment_id: garment.id as string })}
      />
    );
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={`delete ${name}?`}
      description="It leaves your wardrobe now. You can restore it from recently deleted for 30 days."
      confirmLabel="delete"
      confirmPending={deletion.isPending}
      confirmPendingLabel="deleting"
      onConfirm={() => deletion.run({ garment_id: garment.id as string })}
    />
  );
}
