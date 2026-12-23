import { CutoutTile, Tag } from "@/components/garderobe";
import { isCentredRole } from "@/components/outfits/look-pieces";
import { WeatherMark } from "@/components/outfits/weather-mark";
import { summariseWeather } from "@/lib/domain/outfits/planner-weather";
import { isDayPlanned, type WeeklyPlanDay } from "@/lib/domain/outfits/week-plan";

/** Monday to Sunday in one row. The open day carries the ink rule. */
export function WeekGrid({
  days,
  todayIso,
  activeDayKey,
  onSelectDay
}: {
  days: WeeklyPlanDay[];
  todayIso: string;
  activeDayKey: string;
  onSelectDay: (dayKey: string) => void;
}) {
  return (
    <ul className="grid grid-cols-7">
      {days.map((day) => {
        const isActive = day.key === activeDayKey;
        const weather = summariseWeather(day);
        const garments = day.generatedOutfit?.garments ?? [];

        return (
          <li key={day.key} className="min-w-0 border-l border-line first:border-l-0">
            <button
              type="button"
              aria-pressed={isActive}
              aria-label={describeDay(day, weather.label, todayIso)}
              onClick={() => onSelectDay(day.key)}
              className={`flex h-full w-full flex-col gap-s8 border-t-2 px-s4 pb-s14 pt-s14 text-left md:px-s14 ${
                isActive ? "border-ink bg-paper" : "border-line hover:bg-paper-warm"
              }`}
            >
              <span className={`text-meta ${day.dateIso === todayIso ? "text-oxblood" : "text-ink-meta"}`}>
                {day.dateIso === todayIso ? "today" : day.shortLabel.toLowerCase()}
              </span>
              <span className="text-numeral-sm text-ink">{Number(day.dateIso.slice(8))}</span>

              <span className="flex flex-col gap-s4 lg:flex-row lg:items-center lg:gap-s8">
                <WeatherMark profile={weather.profile} />
                <span className="hidden text-meta text-ink-meta md:block">{weather.temperatureLabel}</span>
              </span>

              <span className="block w-full">
                {garments.length ? (
                  <span className="grid grid-cols-1 gap-s4 md:grid-cols-2">
                    {garments.slice(0, 4).map((garment, index) => (
                      <CutoutTile
                        key={garment.id}
                        src={garment.preview_url ?? null}
                        alt=""
                        centre={isCentredRole(garment.role)}
                        sizes="70px"
                        className={index > 0 ? "hidden md:block" : ""}
                      />
                    ))}
                  </span>
                ) : (
                  <span className="block aspect-[.78] w-full rounded-tile border border-dashed border-line-section" />
                )}
              </span>

              <span className="hidden min-h-9 text-meta text-slate md:block">
                {day.occasion.trim() || (isDayPlanned(day) ? "" : "nothing planned")}
              </span>
              {day.savedOutfitId ? (
                <span className="hidden md:block">
                  <Tag>saved</Tag>
                </span>
              ) : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function describeDay(day: WeeklyPlanDay, weatherLabel: string, todayIso: string): string {
  return [
    `${day.label} ${day.dateLabel}`,
    day.dateIso === todayIso ? "today" : null,
    weatherLabel.toLowerCase(),
    day.occasion.trim() || null,
    day.savedOutfitId ? "look saved" : isDayPlanned(day) ? "planned" : "nothing planned"
  ]
    .filter(Boolean)
    .join(", ");
}
