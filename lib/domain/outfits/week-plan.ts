import type { GeneratedOutfit, OutfitWithItems } from "@/lib/domain/outfits";
import { bucketOutfitsByDate } from "@/lib/domain/outfits/calendar";
import { readOutfitExplanation } from "@/lib/domain/outfits/explanation";
import { garmentRole } from "@/lib/domain/outfits/roles";
import { formatDressCode } from "@/lib/domain/outfits/planner-occasion";
import type { DayWeather } from "@/lib/domain/outfits/planner-weather";
import type { WeatherProfile } from "@/lib/domain/style-rules/knowledge/weather";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";
import { localWeatherContextSchema, type LocalWeatherContext } from "@/lib/domain/weather";

export type WeeklyPlanDay = DayWeather & {
  key: string;
  label: string;
  shortLabel: string;
  dateIso: string;
  dateLabel: string;
  occasion: string;
  dressCode: string;
  locationQuery: string;
  generatedOutfit: GeneratedOutfit | null;
  savedOutfitId: string | null;
};

export type PlannerGarment = Pick<
  GarmentListItem,
  "id" | "title" | "category" | "subcategory" | "preview_url"
>;

export function toDateIso(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}

/** Reads a plain date as local midnight. `new Date(iso)` would read it as UTC. */
export function fromDateIso(dateIso: string): Date {
  const [year, month, day] = dateIso.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function startOfWeekMonday(date: Date): Date {
  const daysSinceMonday = (date.getDay() + 6) % 7;
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - daysSinceMonday);
}

function formatLocal(date: Date, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat("en-AU", options).format(date);
}

/** Weekends start warm, because the profile only stands in until a forecast loads. */
function defaultWeatherProfileForDay(index: number): WeatherProfile {
  return index >= 5 ? "warm_sun" : "mild_clear";
}

/** Monday to Sunday around `today`, with looks already saved for those dates filled in. */
export function createInitialWeek({
  today,
  preferredLocation = null,
  wardrobeItems = [],
  savedOutfits = []
}: {
  today: Date;
  preferredLocation?: string | null;
  wardrobeItems?: PlannerGarment[];
  savedOutfits?: OutfitWithItems[];
}): WeeklyPlanDay[] {
  const monday = startOfWeekMonday(today);

  const week = Array.from({ length: 7 }, (_, index): WeeklyPlanDay => {
    const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + index);
    const label = formatLocal(date, { weekday: "long" });

    return {
      key: label.toLowerCase(),
      label,
      shortLabel: formatLocal(date, { weekday: "short" }),
      dateIso: toDateIso(date),
      dateLabel: formatLocal(date, { day: "numeric", month: "short" }),
      occasion: "",
      dressCode: "any",
      weatherMode: "auto",
      manualWeatherProfile: defaultWeatherProfileForDay(index),
      locationQuery: preferredLocation ?? "",
      weatherContext: null,
      generatedOutfit: null,
      savedOutfitId: null
    };
  });

  return hydrateWeekFromSavedOutfits(week, wardrobeItems, savedOutfits);
}

/** The day to open on: today, or Monday when today is not in the week. */
export function initialActiveDayKey(days: WeeklyPlanDay[], today: Date): string {
  const todayIso = toDateIso(today);
  return days.find((day) => day.dateIso === todayIso)?.key ?? days[0]?.key ?? "monday";
}

export function hydrateWeekFromSavedOutfits(
  days: WeeklyPlanDay[],
  wardrobeItems: PlannerGarment[],
  savedOutfits: OutfitWithItems[]
): WeeklyPlanDay[] {
  const wardrobeById = new Map(wardrobeItems.map((item) => [item.id, item]));
  const latestByDate = bucketOutfitsByDate(savedOutfits);

  return days.map((day) => {
    const savedOutfit = latestByDate.get(day.dateIso);
    if (!savedOutfit) return day;

    const weatherContext = parseSavedWeatherContext(savedOutfit);
    return {
      ...day,
      occasion: savedOutfit.occasion ?? day.occasion,
      dressCode: savedOutfit.dress_code ?? day.dressCode,
      weatherMode: weatherContext ? "auto" : day.weatherMode,
      weatherContext: weatherContext ?? day.weatherContext,
      generatedOutfit: outfitFromSaved(savedOutfit, wardrobeById),
      savedOutfitId: savedOutfit.id
    };
  });
}

function parseSavedWeatherContext(outfit: OutfitWithItems): LocalWeatherContext | null {
  return localWeatherContextSchema.safeParse(outfit.weather_context_json).data ?? null;
}

/** Wardrobe details win over the saved copy, because a piece can be renamed later. */
function outfitFromSaved(
  outfit: OutfitWithItems,
  wardrobeById: Map<string | undefined, PlannerGarment>
): GeneratedOutfit {
  return {
    garments: outfit.items.map((item) => {
      const garment = wardrobeById.get(item.garment_id);
      return {
        id: item.garment_id,
        title: garment?.title ?? item.garment.title ?? null,
        category: garment?.category ?? item.garment.category,
        role: item.role,
        preview_url: garment?.preview_url ?? null
      };
    }),
    ...readOutfitExplanation(outfit.explanation_json),
    explanation: outfit.explanation ?? null
  };
}

/** A look put together by hand. It has no reasons, because no rule chose it. */
export function outfitFromGarments(garments: PlannerGarment[]): GeneratedOutfit {
  return {
    garments: garments.flatMap((garment) =>
      garment.id
        ? [
            {
              id: garment.id,
              title: garment.title ?? null,
              category: garment.category,
              role: garmentRole(garment),
              preview_url: garment.preview_url ?? null
            }
          ]
        : []
    ),
    firedRules: [],
    insights: [],
    explanation: null
  };
}

export function isDayPlanned(day: WeeklyPlanDay): boolean {
  return Boolean(day.generatedOutfit || day.occasion.trim());
}

/** For example, "Monday, Work Day". */
export function buildPlannedOutfitTitle(day: WeeklyPlanDay): string {
  const occasion = day.occasion.trim() || formatDressCode(day.dressCode);
  return occasion === "Any" ? `${day.label} planned outfit` : `${day.label}, ${occasion}`;
}

export function formatWeekRange(days: WeeklyPlanDay[]): string {
  const first = days[0];
  const last = days.at(-1);
  return first && last ? `${first.dateLabel} to ${last.dateLabel}` : "this week";
}

/** Names the month that the calendar shows, which is the month the week starts in. */
export function formatPlannerMonth(days: WeeklyPlanDay[]): string {
  return days[0]
    ? formatLocal(fromDateIso(days[0].dateIso), { month: "long", year: "numeric" })
    : "";
}

export type PlannerCalendarCell = {
  key: string;
  /** Null for a date in the month before or after. */
  dayNumber: number | null;
  /** Null for a date outside the week being planned. */
  day: WeeklyPlanDay | null;
};

/**
 * Whole Monday-first weeks covering the month that the planned week starts in.
 * When that week runs into the next month, its last days still show.
 */
export function buildPlannerCalendar(days: WeeklyPlanDay[]): PlannerCalendarCell[] {
  if (!days[0]) return [];

  const daysByDate = new Map(days.map((day) => [day.dateIso, day]));
  const first = fromDateIso(days[0].dateIso);
  const month = first.getMonth();
  const monthEnd = new Date(first.getFullYear(), month + 1, 0);
  const cursor = startOfWeekMonday(new Date(first.getFullYear(), month, 1));
  const cells: PlannerCalendarCell[] = [];

  while (cursor <= monthEnd || cells.length % 7 !== 0) {
    const key = toDateIso(cursor);
    const day = daysByDate.get(key) ?? null;
    cells.push({
      key,
      dayNumber: day || cursor.getMonth() === month ? cursor.getDate() : null,
      day
    });
    cursor.setDate(cursor.getDate() + 1);
  }

  return cells;
}
