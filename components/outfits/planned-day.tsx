import { PillButton, Tag, TextLink } from "@/components/garderobe";
import { LookNotes } from "@/components/outfits/look-notes";
import { LookPieces } from "@/components/outfits/look-pieces";
import { LookReasons } from "@/components/outfits/look-reasons";
import { WeatherMark } from "@/components/outfits/weather-mark";
import { formatDressCode } from "@/lib/domain/outfits/planner-occasion";
import { summariseWeather } from "@/lib/domain/outfits/planner-weather";
import type { WeeklyPlanDay } from "@/lib/domain/outfits/week-plan";

/** The open day: its look, the reasons for it and what to do next. */
export function PlannedDay({
  day,
  isSaving,
  onPlan,
  onChoose,
  onSave,
  onClear
}: {
  day: WeeklyPlanDay;
  isSaving: boolean;
  onPlan: () => void;
  onChoose: () => void;
  onSave: () => void;
  onClear: () => void;
}) {
  const weather = summariseWeather(day);
  const outfit = day.generatedOutfit;
  const place = day.weatherMode === "auto" ? day.weatherContext?.location_label : null;

  return (
    <section aria-live="polite" className="grid gap-s32 border-t border-line-section py-s32 md:grid-cols-12 md:gap-x-s46">
      <div className="flex flex-col gap-s20 md:col-span-5">
        <div>
          <div className="flex flex-wrap items-center gap-s14">
            <h2 className="text-section text-ink">{day.label.toLowerCase()}</h2>
            {day.savedOutfitId ? <Tag tone="positive">saved</Tag> : null}
          </div>
          <p className="pt-s8 text-body text-slate">
            {[
              day.dateLabel,
              day.occasion.trim() || null,
              day.dressCode === "any" ? null : formatDressCode(day.dressCode)
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="flex items-center gap-s8 pt-s8 text-body text-slate">
            <WeatherMark profile={weather.profile} />
            {[weather.label, weather.temperatureLabel, place, weather.sourceLabel].filter(Boolean).join(", ")}
          </p>
        </div>

        {outfit ? <LookReasons outfit={outfit} /> : null}

        {outfit ? (
          <div className="flex flex-wrap items-center gap-x-s20 gap-y-s8">
            {day.savedOutfitId ? null : (
              <PillButton type="button" fullWidth={false} onClick={onSave} pending={isSaving} pendingLabel="saving">
                save this look
              </PillButton>
            )}
            <PillButton type="button" variant="secondary" fullWidth={false} onClick={onPlan} disabled={isSaving}>
              try another
            </PillButton>
            <TextLink type="button" onClick={onClear} disabled={isSaving}>
              {day.savedOutfitId ? "plan this day again" : "clear"}
            </TextLink>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-s8">
            <PillButton type="button" fullWidth={false} onClick={onPlan}>
              put a look together
            </PillButton>
            <PillButton type="button" variant="secondary" fullWidth={false} onClick={onChoose}>
              choose the pieces
            </PillButton>
          </div>
        )}
      </div>

      <div className="min-w-0 md:col-span-7">
        {outfit ? (
          <>
            <LookPieces garments={outfit.garments} />
            <LookNotes outfit={outfit} />
          </>
        ) : (
          <p className="max-w-reading text-statement text-ink-meta">
            Nothing is planned for {day.label} yet. A look comes from pieces you already own, chosen for the
            weather and the occasion.
          </p>
        )}
      </div>
    </section>
  );
}
