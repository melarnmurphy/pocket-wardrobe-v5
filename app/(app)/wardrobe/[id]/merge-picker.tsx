"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { LoadResult } from "@/app/wardrobe/actions";
import { BottomSheet, FieldError, PillButton, SheetAction } from "@/components/garderobe";
import { MergeDialog } from "@/components/garderobe/wardrobe/merge-dialog";
import type { WardrobeAction } from "@/components/wardrobe/types";
import { useWardrobeAction } from "@/components/wardrobe/use-wardrobe-action";
import type { GarmentSummary } from "@/lib/domain/wardrobe/service";

type MergePickerProps = {
  sourceGarmentId: string;
  sourceTitle: string;
  loadTargetsAction: (garmentId: string) => Promise<LoadResult<GarmentSummary[]>>;
  mergeAction: WardrobeAction;
};

/** Merges this piece into another. The other pieces load when they are asked for. */
export function MergePicker({ sourceGarmentId, sourceTitle, loadTargetsAction, mergeAction }: MergePickerProps) {
  const router = useRouter();
  const [isLoading, startLoading] = useTransition();
  const [targets, setTargets] = useState<GarmentSummary[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [target, setTarget] = useState<GarmentSummary | null>(null);
  const merge = useWardrobeAction(mergeAction, (result) => {
    setTarget(null);
    if (result.status === "success" && result.garmentId) {
      router.push(`/wardrobe/${result.garmentId}` as Route);
    }
  });

  const open = () =>
    startLoading(async () => {
      const result = await loadTargetsAction(sourceGarmentId);
      setLoadError(result.status === "error" ? result.message : null);
      setTargets(result.status === "success" ? result.data : null);
    });

  const error = loadError ?? merge.error;

  return (
    <div>
      <PillButton type="button" size="compact" variant="secondary" fullWidth={false} pending={isLoading} onClick={open}>
        merge with another piece
      </PillButton>

      <BottomSheet
        open={targets !== null}
        onClose={() => setTargets(null)}
        title="merge into which piece?"
        description="Use this when the same piece was added twice."
      >
        {targets?.length ? (
          targets.map((option, index) => (
            <SheetAction
              key={option.id}
              last={index === targets.length - 1}
              onClick={() => {
                setTargets(null);
                setTarget(option);
              }}
            >
              {option.title || option.category}
            </SheetAction>
          ))
        ) : (
          <p className="pb-s14 text-body text-slate">There are no other pieces to merge into.</p>
        )}
      </BottomSheet>

      <MergeDialog
        open={target !== null}
        sourceTitle={sourceTitle}
        targetTitle={target ? target.title || target.category : ""}
        pending={merge.isPending}
        onClose={() => setTarget(null)}
        onConfirm={() =>
          target && merge.run({ source_garment_id: sourceGarmentId, target_garment_id: target.id })
        }
      />

      {error ? <FieldError>{error}</FieldError> : null}
    </div>
  );
}
