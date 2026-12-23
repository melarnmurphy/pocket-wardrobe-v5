"use client";

import { useEffect, useState } from "react";
import { BottomSheet, SheetAction } from "@/components/garderobe/bottom-sheet";
import { Dialog } from "@/components/garderobe/dialog";
import { Field, FieldError } from "@/components/garderobe/field";
import { PillButton } from "@/components/garderobe/pill-button";
import type { WardrobeAction } from "@/components/wardrobe/types";
import { submitTo, toastResult, useWardrobeAction } from "@/components/wardrobe/use-wardrobe-action";

type ManageCollectionSheetProps = {
  open: boolean;
  collection: { id: string; name: string } | null;
  onClose: () => void;
  onDeleted: () => void;
  renameAction: WardrobeAction;
  deleteAction: WardrobeAction;
  /** Called after a rename, for a caller that shows the name elsewhere. */
  onRenamed?: () => void;
};

/** Renames or deletes a collection. The pieces in it are never touched. */
export function ManageCollectionSheet({
  open,
  collection,
  onClose,
  onDeleted,
  renameAction,
  deleteAction,
  onRenamed
}: ManageCollectionSheetProps) {
  const [name, setName] = useState(collection?.name ?? "");
  const [isAsking, setIsAsking] = useState(false);

  const rename = useWardrobeAction(renameAction, (result) => {
    if (result.status !== "success") return;
    toastResult(result, "The collection is renamed.");
    onClose();
    onRenamed?.();
  });
  const deletion = useWardrobeAction(deleteAction, (result) => {
    // A failure closes only the question, so the error on the sheet can be read.
    setIsAsking(false);
    if (result.status !== "success") return;
    toastResult(result, "The collection is deleted.");
    onDeleted();
  });

  useEffect(() => setName(collection?.name ?? ""), [collection]);

  if (!collection) return null;

  return (
    <>
      <BottomSheet open={open} onClose={onClose} title="edit collection">
        <form onSubmit={submitTo(rename.dispatch)} className="flex flex-col gap-s14">
          <input type="hidden" name="collection_id" value={collection.id} />
          <Field
            label="name"
            name="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
            error={rename.error}
          />
          <PillButton type="submit" size="compact" pending={rename.isPending} pendingLabel="saving">
            save name
          </PillButton>
        </form>
        <div className="pt-s14">
          <SheetAction destructive last onClick={() => setIsAsking(true)}>
            delete collection
          </SheetAction>
        </div>
        {deletion.error ? <FieldError>{deletion.error}</FieldError> : null}
      </BottomSheet>

      <Dialog
        open={isAsking}
        onClose={() => setIsAsking(false)}
        title={`delete ${collection.name}?`}
        description="The pieces in it stay in your wardrobe. Only the grouping goes."
        confirmLabel="delete collection"
        confirmPending={deletion.isPending}
        confirmPendingLabel="deleting"
        onConfirm={() => deletion.run({ collection_id: collection.id })}
      />
    </>
  );
}
