"use client";

import { useEffect, useRef, useState } from "react";
import type { UpdateDays } from "@/components/outfits/use-week-plan";
import { fetchWeather, fetchWeatherForDates, locatePerson } from "@/components/outfits/weather-client";
import type { WeeklyPlanDay } from "@/lib/domain/outfits/week-plan";
import type { WeatherProvider } from "@/lib/domain/weather";
import { showAppToast } from "@/lib/ui/app-toast";

type PlannerWeatherOptions = {
  days: WeeklyPlanDay[];
  activeDay: WeeklyPlanDay;
  provider: WeatherProvider;
  preferredLocation: string | null;
  updateDays: UpdateDays;
  updateDay: (dayKey: string, updates: Partial<WeeklyPlanDay>) => void;
};

export type WeatherLookup = "place" | "current";

/** Loads the forecast: for the whole week at the saved suburb, then for one day on request. */
export function usePlannerWeather({
  days,
  activeDay,
  provider,
  preferredLocation,
  updateDays,
  updateDay
}: PlannerWeatherOptions) {
  const [pending, setPending] = useState<WeatherLookup | null>(null);
  const [error, setError] = useState<string | null>(null);
  const filledLocations = useRef(new Set<string>());

  useEffect(() => {
    const location = preferredLocation?.trim();
    if (!location || filledLocations.current.has(location)) return;

    filledLocations.current.add(location);
    const waiting = days.filter(
      (day) =>
        day.weatherMode === "auto" && !day.weatherContext && day.locationQuery.trim() === location
    );
    if (!waiting.length) return;

    const waitingKeys = new Set(waiting.map((day) => day.key));
    fetchWeatherForDates({
      location,
      dates: waiting.map((day) => day.dateIso).join(","),
      provider
    })
      .then((forecasts) => {
        updateDays((day) => {
          const forecast = forecasts[day.dateIso];
          return forecast && waitingKeys.has(day.key)
            ? {
                ...day,
                weatherContext: forecast,
                locationQuery: forecast.location_label || day.locationQuery
              }
            : day;
        });
      })
      .catch(() => {
        // The week still works with the typical weather it opened on.
        filledLocations.current.delete(location);
      });
  }, [days, preferredLocation, provider, updateDays]);

  async function lookUp(kind: WeatherLookup) {
    const day = activeDay;
    const location = day.locationQuery.trim();
    setError(null);

    if (kind === "place" && !location) {
      setError("Enter a suburb or city to load its forecast.");
      return;
    }

    setPending(kind);
    try {
      const place = kind === "place" ? { location } : await locatePerson();
      const forecast = await fetchWeather({ ...place, weather_date: day.dateIso, provider });

      updateDay(day.key, {
        weatherMode: "auto",
        weatherContext: forecast,
        locationQuery: forecast.location_label ?? day.locationQuery
      });
      showAppToast({
        tone: "success",
        message: `${forecast.profile_label} in ${forecast.location_label} on ${day.label}.`
      });
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : "We couldn't load the forecast. Try again."
      );
    } finally {
      setPending(null);
    }
  }

  return { pending, error, lookUp };
}
