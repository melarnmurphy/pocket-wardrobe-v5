import { Plus } from "lucide-react";
import { CutoutTile } from "@/components/garderobe";
import { isCentredRole } from "@/components/outfits/look-pieces";
import { buildPlannerCalendar, type WeeklyPlanDay } from "@/lib/domain/outfits/week-plan";

const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

/** The planned week in its month. Only the seven days being planned can be opened. */
export function MonthGrid({
  days,
  activeDayKey,
  onSelectDay,
  onAddLook
}: {
  days: WeeklyPlanDay[];
  activeDayKey: string;
  onSelectDay: (dayKey: string) => void;
  onAddLook: (dayKey: string) => void;
}) {
  return (
    <div>
      <div aria-hidden="true" className="grid grid-cols-7 border-b border-line-section">
        {WEEKDAYS.map((weekday) => (
          <span key={weekday} className="py-s8 text-center text-meta text-ink-meta">
            {weekday}
          </span>
        ))}
      </div>
      <ul className="grid grid-cols-7">
        {buildPlannerCalendar(days).map(({ key, dayNumber, day }) =>
          day ? (
            <MonthDay
              key={key}
              day={day}
              isActive={day.key === activeDayKey}
              onSelect={() => onSelectDay(day.key)}
              onAddLook={() => {
                onSelectDay(day.key);
                onAddLook(day.key);
              }}
            />
          ) : (
            <li key={key} className="min-h-16 border-b border-line p-s8 text-meta text-ink-meta">
              {dayNumber}
            </li>
          )
        )}
      </ul>
    </div>
  );
}

function MonthDay({
  day,
  isActive,
  onSelect,
  onAddLook
}: {
  day: WeeklyPlanDay;
  isActive: boolean;
  onSelect: () => void;
  onAddLook: () => void;
}) {
  const name = `${day.label} ${day.dateLabel}`;
  const garments = day.generatedOutfit?.garments ?? [];

  return (
    <li className={`flex flex-col gap-s8 border-b border-line p-s4 md:p-s8 ${isActive ? "bg-paper" : ""}`}>
      <button
        type="button"
        aria-pressed={isActive}
        aria-label={`open ${name}`}
        onClick={onSelect}
        className={`min-h-8 rounded-control text-left text-item hover:text-oxblood pointer-coarse:min-h-11 ${
          isActive ? "font-medium text-oxblood" : "text-ink"
        }`}
      >
        {Number(day.dateIso.slice(8))}
      </button>
      {garments.length ? (
        <button type="button" onClick={onSelect} tabIndex={-1} aria-hidden="true" className="grid gap-s4 md:grid-cols-2">
          {garments.slice(0, 2).map((garment, index) => (
            <CutoutTile
              key={garment.id}
              src={garment.preview_url ?? null}
              alt=""
              centre={isCentredRole(garment.role)}
              sizes="80px"
              className={index > 0 ? "hidden md:block" : ""}
            />
          ))}
        </button>
      ) : (
        <button
          type="button"
          aria-label={`choose a look for ${name}`}
          onClick={onAddLook}
          className="flex min-h-11 flex-1 items-center justify-center rounded-tile border border-dashed border-line-control text-ink-meta hover:text-ink"
        >
          <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
      )}
    </li>
  );
}
