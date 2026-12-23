import { describe, expect, it } from "vitest";
import {
  choosePrimaryEvent,
  formatDressCode,
  formatOccasionText,
  parseOccasion,
  toggleSecondaryEvent
} from "@/lib/domain/outfits/planner-occasion";
import {
  buildWeatherPayload,
  summariseWeather,
  weatherProfileFor,
  type DayWeather
} from "@/lib/domain/outfits/planner-weather";
import { recentOutfitGarmentIds } from "@/lib/domain/outfits/recent-wears";
import type { LocalWeatherContext } from "@/lib/domain/weather";

describe("planner occasions", () => {
  it("reads the main occasion apart from the extra ones", () => {
    expect(parseOccasion("Work Day + Dinner")).toEqual({
      primaryText: "Work Day",
      primaryLabel: "Work Day",
      isCustomPrimary: false,
      secondaryLabels: ["Dinner"]
    });
    expect(parseOccasion("Graduation").isCustomPrimary).toBe(true);
    expect(parseOccasion("").isCustomPrimary).toBe(false);
  });

  it("drops an extra occasion when it becomes the main one", () => {
    expect(choosePrimaryEvent("Work Day + Dinner + Event", "dinner")).toBe("Dinner + Event");
    expect(choosePrimaryEvent("Work Day + Dinner", "custom")).toBe("Custom + Dinner");
  });

  it("adds and removes an extra occasion", () => {
    expect(toggleSecondaryEvent("Work Day", "Dinner")).toBe("Work Day + Dinner");
    expect(toggleSecondaryEvent("Work Day + Dinner", "Dinner")).toBe("Work Day");
    expect(formatOccasionText(" ", ["Dinner"])).toBe("Dinner");
  });

  it("names a dress code in words", () => {
    expect(formatDressCode("smart_casual")).toBe("smart casual");
    expect(formatDressCode("any")).toBe("Any");
  });
});

const forecast: LocalWeatherContext = {
  profile: "cold_rain",
  profile_label: "Cold rain",
  profile_source: "live",
  location_label: "Adelaide",
  location_key: "adelaide",
  latitude: -34.9,
  longitude: 138.6,
  timezone: "Australia/Adelaide",
  weather_date: "2026-12-23",
  current_temperature_c: null,
  apparent_temperature_c: null,
  temp_min_c: 8.6,
  temp_max_c: 13.2,
  precipitation_chance: 80,
  wind_speed_kph: null,
  weather_code: null,
  condition_summary: null,
  provider: "open-meteo"
};
const day: DayWeather = {
  weatherMode: "auto",
  manualWeatherProfile: "mild_clear",
  weatherContext: forecast
};

describe("planner weather", () => {
  it("uses the forecast while the day is set to follow it", () => {
    expect(weatherProfileFor(day)).toBe("cold_rain");
    expect(buildWeatherPayload(day)).toBe(forecast);
    expect(summariseWeather(day)).toEqual({
      profile: "cold_rain",
      label: "Cold rain",
      temperatureLabel: "9 to 13°C",
      sourceLabel: null
    });
  });

  it("uses the chosen weather once the day is set by hand", () => {
    const manual: DayWeather = { ...day, weatherMode: "manual" };
    expect(buildWeatherPayload(manual)).toEqual({
      profile: "mild_clear",
      profile_label: "Mild clear",
      profile_source: "manual_override"
    });
    expect(summariseWeather(manual).temperatureLabel).toBe("22°C");
  });

  it("says when the figures are an estimate and copes with missing ones", () => {
    const estimate = {
      ...forecast,
      profile_source: "historical_fallback" as const,
      temp_min_c: null,
      temp_max_c: null
    };
    expect(summariseWeather({ ...day, weatherContext: estimate })).toMatchObject({
      sourceLabel: "estimate",
      temperatureLabel: ""
    });
    expect(
      summariseWeather({ ...day, weatherContext: { ...forecast, current_temperature_c: 0 } })
        .temperatureLabel
    ).toBe("0°C");
  });
});

describe("recentOutfitGarmentIds", () => {
  it("keeps pieces from looks saved in the last seven days", () => {
    const outfit = (createdAt: string | undefined, garmentId: string) =>
      ({ created_at: createdAt, items: [{ garment_id: garmentId }] }) as never;
    const now = Date.parse("2026-12-23T00:00:00Z");

    expect(
      recentOutfitGarmentIds(
        [outfit("2026-12-20T00:00:00Z", "new"), outfit("2026-12-01T00:00:00Z", "old"), outfit(undefined, "none")],
        now
      )
    ).toEqual(["new"]);
  });
});
