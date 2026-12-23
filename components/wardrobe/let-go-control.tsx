"use client";

import { Chip, PillButton } from "@/components/garderobe";
import type { WardrobeAction } from "@/components/wardrobe/types";
import { toFormData, useSavedChoice } from "@/components/wardrobe/use-saved-choice";
import { LET_GO_REASON_VALUES, type LetGoReason } from "@/lib/domain/wardrobe";

/** Puts a piece on the let-go list with a reason, or takes it off again. */
export function LetGoControl({
  garmentId,
  reason,
  addAction,
  removeAction
}: {
  garmentId: string;
  reason: LetGoReason | null;
  addAction: WardrobeAction;
  removeAction: WardrobeAction;
}) {
  const { value, save } = useSavedChoice<LetGoReason | null>(reason);

  if (value) {
    return (
      <div className="flex flex-wrap items-center gap-s14">
        <p className="text-body text-slate">It is on your let-go list as {value}.</p>
        <PillButton
          type="button"
          size="compact"
          variant="secondary"
          fullWidth={false}
          onClick={() => save(null, removeAction, toFormData({ garment_id: garmentId }))}
        >
          keep it
        </PillButton>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-s14">
      <p className="text-body text-slate">
        Choose a reason, and the piece joins your let-go list. It stays in the wardrobe until you decide.
      </p>
      <div className="flex flex-wrap gap-s8">
        {LET_GO_REASON_VALUES.map((option) => (
          <Chip
            key={option}
            type="button"
            onClick={() => save(option, addAction, toFormData({ garment_id: garmentId, reason: option }))}
          >
            {option}
          </Chip>
        ))}
      </div>
    </div>
  );
}
