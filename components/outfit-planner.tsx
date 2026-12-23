"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { PageHeader, SegmentedChips } from "@/components/garderobe";
import { MonthGrid } from "@/components/outfits/month-grid";
import { PlannedDay } from "@/components/outfits/planned-day";
import { usePlannedLook } from "@/components/outfits/use-planned-look";
import { usePlannerWeather } from "@/components/outfits/use-planner-weather";
import { useWeekPlan } from "@/components/outfits/use-week-plan";
import { WeekGrid } from "@/components/outfits/week-grid";
import { TodayOutfitCard } from "@/components/today-outfit-card";
import type { LookbookListItem } from "@/lib/domain/lookbook/service";
import type { GeneratedOutfit, OutfitWithItems } from "@/lib/domain/outfits";
import { formatPlannerMonth, formatWeekRange, isDayPlanned } from "@/lib/domain/outfits/week-plan";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";
import type { WeatherProvider } from "@/lib/domain/weather";
import { useIdlePreload } from "@/lib/ui/use-idle-preload";

const loadGeneratePanel = () => import("@/components/outfits/generate-look-panel");
const loadAddPanel = () => import("@/components/outfits/add-look-panel");
const loadPanels = () => Promise.all([loadGeneratePanel(), loadAddPanel()]);

const GenerateLookPanel = dynamic(() => loadGeneratePanel().then((module) => module.GenerateLookPanel));
const AddLookPanel = dynamic(() => loadAddPanel().then((module) => module.AddLookPanel));

type OutfitPlannerProps = {
  /** Today in Adelaide, so the server and the browser plan the same week. */
  todayIso: string;
  defaultWeatherProvider: WeatherProvider;
  wardrobeItems: GarmentListItem[];
  lookbookEntries: LookbookListItem[];
  savedOutfits: OutfitWithItems[];
  preferredLocation: string | null;
  /** Piece ids to build a look around, separated by commas. */
  chosenPieces?: string | null;
  trendSignalId?: string | null;
  todayOutfit?: GeneratedOutfit | null;
};

/** Plans a look for each day of the week. */
export function OutfitPlanner({
  todayIso,
  defaultWeatherProvider,
  wardrobeItems,
  lookbookEntries,
  savedOutfits,
  preferredLocation,
  chosenPieces,
  trendSignalId,
  todayOutfit
}: OutfitPlannerProps) {
  const [view, setView] = useState<"week" | "month">("week");
  const [isChoosing, setIsChoosing] = useState(false);
  const { days, activeDay, openDay, updateDays, updateDay } = useWeekPlan({
    todayIso,
    preferredLocation,
    wardrobeItems,
    savedOutfits
  });
  const weather = usePlannerWeather({
    days,
    activeDay,
    provider: defaultWeatherProvider,
    preferredLocation,
    updateDays,
    updateDay
  });
  const look = usePlannedLook({ activeDay, updateDay, trendSignalId, chosenPieces });
  useIdlePreload(loadPanels);

  const plannedCount = days.filter(isDayPlanned).length;

  return (
    <>
      <PageHeader
        title="plan the week"
        summary={`${view === "week" ? formatWeekRange(days) : formatPlannerMonth(days)} · ${plannedCount} of ${days.length} days planned`}
        actions={
          <SegmentedChips
            legend="view"
            hideLegend
            value={view}
            onChange={setView}
            options={[
              { value: "week", label: "week" },
              { value: "month", label: "month" }
            ]}
          />
        }
      />

      <div className="pt-s32">
        {view === "week" ? (
          <WeekGrid days={days} todayIso={todayIso} activeDayKey={activeDay.key} onSelectDay={openDay} />
        ) : (
          <MonthGrid
            days={days}
            activeDayKey={activeDay.key}
            onSelectDay={openDay}
            onAddLook={() => setIsChoosing(true)}
          />
        )}
      </div>

      <PlannedDay
        day={activeDay}
        isSaving={look.pending === "save"}
        onPlan={look.openPanel}
        onChoose={() => setIsChoosing(true)}
        onSave={look.save}
        onClear={() => updateDay(activeDay.key, { generatedOutfit: null, savedOutfitId: null })}
      />

      {todayOutfit ? <TodayOutfitCard outfit={todayOutfit} compact /> : null}

      {look.isPanelOpen ? (
        <GenerateLookPanel
          open
          onClose={look.closePanel}
          day={activeDay}
          weather={weather}
          onUpdate={(updates) => updateDay(activeDay.key, updates)}
          wardrobeItems={wardrobeItems}
          chosenIds={look.chosenIds}
          onRemovePiece={look.removePiece}
          onGenerate={look.generate}
          pending={look.pending === "generate"}
          error={look.error}
        />
      ) : null}
      {isChoosing ? (
        <AddLookPanel
          open
          onClose={() => setIsChoosing(false)}
          day={activeDay}
          wardrobeItems={wardrobeItems}
          lookbookEntries={lookbookEntries}
          onApplyLook={(outfit) => {
            updateDay(activeDay.key, { generatedOutfit: outfit, savedOutfitId: null });
            setIsChoosing(false);
          }}
        />
      ) : null}
    </>
  );
}
