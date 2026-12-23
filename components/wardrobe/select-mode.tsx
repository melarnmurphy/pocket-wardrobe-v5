"use client";

import { useState } from "react";
import { Dialog } from "@/components/garderobe";
import { NewCollectionSheet } from "@/components/garderobe/wardrobe/new-collection-sheet";
import { SelectModeBar } from "@/components/garderobe/wardrobe/select-mode-bar";
import type { WardrobeAction } from "@/components/wardrobe/types";
import { toastResult, useWardrobeAction } from "@/components/wardrobe/use-wardrobe-action";

/** What can be done to several pieces at once. */
export function SelectMode({
  selectedIds,
  onExit,
  deleteAction,
  createCollectionAction
}: {
  selectedIds: string[];
  onExit: () => void;
  deleteAction: WardrobeAction;
  createCollectionAction: WardrobeAction;
}) {
  const [asking, setAsking] = useState<"delete" | "collection" | null>(null);
  const count = selectedIds.length;
  const deletion = useWardrobeAction(deleteAction, (result) => {
    toastResult(result, "The pieces are deleted.");
    setAsking(null);
    if (result.status === "success" || result.status === "partial") onExit();
  });

  return (
    <>
      <SelectModeBar
        selectedCount={count}
        onRequestDelete={() => setAsking("delete")}
        onRequestNewCollection={() => setAsking("collection")}
        onExit={onExit}
      />
      <Dialog
        open={asking === "delete"}
        onClose={() => setAsking(null)}
        title={count === 1 ? "delete 1 piece?" : `delete ${count} pieces?`}
        description="A piece in a saved look or a live listing stays where it is. You can restore the others from recently deleted for 30 days."
        confirmLabel="delete"
        confirmPending={deletion.isPending}
        confirmPendingLabel="deleting"
        onConfirm={() => deletion.run({ garment_id: selectedIds })}
      />
      <NewCollectionSheet
        open={asking === "collection"}
        garmentIds={selectedIds}
        onClose={() => setAsking(null)}
        createAction={createCollectionAction}
      />
    </>
  );
}
