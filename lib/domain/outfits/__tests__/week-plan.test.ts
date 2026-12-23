import { describe, expect, it } from "vitest";
import type { OutfitWithItems } from "@/lib/domain/outfits";
import {
  buildPlannedOutfitTitle,
  buildPlannerCalendar,
  createInitialWeek,
  formatPlannerMonth,
  formatWeekRange,
  initialActiveDayKey,
  isDayPlanned,
  outfitFromGarments
} from "@/lib/domain/outfits/week-plan";

const SHIRT = "11111111-1111-4111-8111-111111111111";
const WEDNESDAY = new Date(2026, 11, 23, 9);

const saved: OutfitWithItems = {
  id: "22222222-2222-4222-8222-222222222222",
  user_id: "33333333-3333-4333-8333-333333333333",
  title: "Friday",
  occasion: "Dinner",
  dress_code: "smart_casual",
  planned_for: "2026-12-25",
  created_at: "2026-12-22T00:00:00Z",
  weather_context_json: {},
  explanation: "It holds together.",
  explanation_json: { rules: [{ description: "Navy pairs with cream", garment_ids: [SHIRT] }] },
  source_type: "planner",
  items: [
    {
      id: "44444444-4444-4444-8444-444444444444",
      outfit_id: "22222222-2222-4222-8222-222222222222",
      garment_id: SHIRT,
      role: "top",
      garment: { id: SHIRT, title: "Old name", category: "shirt" }
    }
  ]
};

describe("createInitialWeek", () => {
  it("runs Monday to Sunday around the given day", () => {
    const week = createInitialWeek({ today: WEDNESDAY, preferredLocation: "Adelaide" });

    expect(week.map((day) => day.dateIso)).toEqual([
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
      "2026-12-24",
      "2026-12-25",
      "2026-12-26",
      "2026-12-27"
    ]);
    expect(week[0]).toMatchObject({ key: "monday", locationQuery: "Adelaide", weatherMode: "auto" });
    expect(initialActiveDayKey(week, WEDNESDAY)).toBe("wednesday");
    expect(formatWeekRange(week)).toBe("21 Dec to 27 Dec");
  });

  it("puts a Sunday at the end of its week", () => {
    const week = createInitialWeek({ today: new Date(2026, 11, 27, 23, 30) });
    expect(week[0].dateIso).toBe("2026-12-21");
    expect(week[6].dateIso).toBe("2026-12-27");
  });

  it("fills in a look saved for one of the days, using the piece's current name", () => {
    const week = createInitialWeek({
      today: WEDNESDAY,
      wardrobeItems: [{ id: SHIRT, title: "Navy shirt", category: "shirt", preview_url: "/shirt.png" }],
      savedOutfits: [saved]
    });
    const friday = week[4];

    expect(friday).toMatchObject({
      occasion: "Dinner",
      dressCode: "smart_casual",
      savedOutfitId: saved.id
    });
    expect(friday.generatedOutfit?.garments[0]).toMatchObject({
      title: "Navy shirt",
      role: "top",
      preview_url: "/shirt.png"
    });
    expect(friday.generatedOutfit?.firedRules[0]?.description).toBe("Navy pairs with cream");
    expect(week.filter(isDayPlanned)).toHaveLength(1);
  });
});

describe("buildPlannedOutfitTitle", () => {
  const [monday] = createInitialWeek({ today: WEDNESDAY });

  it("uses the occasion, then the dress code, then neither", () => {
    expect(buildPlannedOutfitTitle({ ...monday, occasion: "Work Day" })).toBe("Monday, Work Day");
    expect(buildPlannedOutfitTitle({ ...monday, dressCode: "black_tie" })).toBe("Monday, black tie");
    expect(buildPlannedOutfitTitle(monday)).toBe("Monday planned outfit");
  });
});

describe("outfitFromGarments", () => {
  it("gives each piece a role and skips one with no id", () => {
    const outfit = outfitFromGarments([
      { id: SHIRT, title: "Navy shirt", category: "shirt", preview_url: null },
      { id: undefined, title: "Draft", category: "shirt", preview_url: null }
    ]);
    expect(outfit.garments).toHaveLength(1);
    expect(outfit.garments[0].role).toBe("top");
    expect(outfit.firedRules).toEqual([]);
  });
});

describe("buildPlannerCalendar", () => {
  it("covers the month in whole weeks and marks the planned days", () => {
    const week = createInitialWeek({ today: WEDNESDAY });
    const cells = buildPlannerCalendar(week);

    expect(cells.length % 7).toBe(0);
    expect(cells[0]).toMatchObject({ key: "2026-11-30", dayNumber: null, day: null });
    expect(cells.filter((cell) => cell.day)).toHaveLength(7);
    expect(formatPlannerMonth(week)).toBe("December 2026");
  });

  it("still shows the days of a week that runs into the next month", () => {
    const week = createInitialWeek({ today: new Date(2026, 11, 31) });
    const cells = buildPlannerCalendar(week);

    expect(cells.filter((cell) => cell.day).map((cell) => cell.dayNumber)).toEqual([28, 29, 30, 31, 1, 2, 3]);
  });

  it("is empty without a week", () => {
    expect(buildPlannerCalendar([])).toEqual([]);
  });
});
