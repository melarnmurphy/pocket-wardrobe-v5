"use client";

import { SegmentedChips } from "@/components/garderobe";
import type { WardrobeAction } from "@/components/wardrobe/types";
import { toFormData, useSavedChoice } from "@/components/wardrobe/use-saved-choice";
import { AVAILABILITY_VALUES, type Availability } from "@/lib/domain/wardrobe";

const OPTIONS = AVAILABILITY_VALUES.map((value) => ({ value, label: value }));

/** Where a piece is now. It decides whether the piece can be suggested for today. */
export function AvailabilityControl({
  garmentId,
  availability,
  action
}: {
  garmentId: string;
  availability: Availability;
  action: WardrobeAction;
}) {
  const { value, save } = useSavedChoice(availability);
  return (
    <SegmentedChips
      legend="where it is now"
      hideLegend
      value={value}
      options={OPTIONS}
      onChange={(next) => save(next, action, toFormData({ garment_id: garmentId, availability: next }))}
    />
  );
}
