"use client";

import { FieldError, PillButton, SidePanel } from "@/components/garderobe";
import { ChosenPieces } from "@/components/outfits/chosen-pieces";
import { PlanningContextFields } from "@/components/outfits/planning-context-fields";
import type { WeatherLookup } from "@/components/outfits/use-planner-weather";
import type { WeeklyPlanDay } from "@/lib/domain/outfits/week-plan";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";

/** Checks what the day holds before a look is put together for it. */
export function GenerateLookPanel({
  open,
  onClose,
  day,
  weather,
  wardrobeItems,
  chosenIds,
  onRemovePiece,
  onUpdate,
  onGenerate,
  pending,
  error
}: {
  open: boolean;
  onClose: () => void;
  day: WeeklyPlanDay;
  weather: { pending: WeatherLookup | null; error: string | null; lookUp: (kind: WeatherLookup) => void };
  wardrobeItems: GarmentListItem[];
  /** The pieces the look has to use, in the order they were chosen. */
  chosenIds: string[];
  onRemovePiece: (garmentId: string) => void;
  onUpdate: (updates: Partial<WeeklyPlanDay>) => void;
  onGenerate: () => void;
  pending: boolean;
  error: string | null;
}) {
  return (
    <SidePanel
      open={open}
      onClose={onClose}
      title={`${day.label}, ${day.dateLabel}`.toLowerCase()}
      description="Tell us what the day holds. The look comes from pieces you already own."
      footer={
        <div className="flex w-full flex-col gap-s14">
          {error ? <FieldError>{error}</FieldError> : null}
          <PillButton type="button" onClick={onGenerate} pending={pending} pendingLabel="putting it together">
            put a look together
          </PillButton>
        </div>
      }
    >
      {chosenIds.length ? (
        <ChosenPieces ids={chosenIds} wardrobeItems={wardrobeItems} onRemove={onRemovePiece} />
      ) : null}
      <PlanningContextFields day={day} weather={weather} onUpdate={onUpdate} />
    </SidePanel>
  );
}
