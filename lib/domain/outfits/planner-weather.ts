import type { WeatherProfile } from "@/lib/domain/style-rules/knowledge/weather";
import type { LocalWeatherContext } from "@/lib/domain/weather";

/** The parts of a planned day that decide its weather. */
export type DayWeather = {
  weatherMode: "manual" | "auto";
  manualWeatherProfile: WeatherProfile;
  weatherContext: LocalWeatherContext | null;
};

export const WEATHER_PROFILE_LABELS: Record<WeatherProfile, string> = {
  warm_sun: "Warm sun",
  mild_clear: "Mild clear",
  cool_breeze: "Cool breeze",
  cold_rain: "Cold rain"
};

/** A typical temperature for a kind of weather that a person chose by hand. */
const TYPICAL_TEMPERATURE: Record<WeatherProfile, number> = {
  warm_sun: 28,
  mild_clear: 22,
  cool_breeze: 16,
  cold_rain: 11
};

/** The forecast in use, or null when the person chose the weather or none has loaded. */
function forecastFor(day: DayWeather): LocalWeatherContext | null {
  return day.weatherMode === "auto" ? day.weatherContext : null;
}

export function weatherProfileFor(day: DayWeather): WeatherProfile {
  return forecastFor(day)?.profile ?? day.manualWeatherProfile;
}

/** What is saved with a planned look. */
export function buildWeatherPayload(day: DayWeather): Record<string, unknown> {
  return (
    forecastFor(day) ?? {
      profile: day.manualWeatherProfile,
      profile_label: WEATHER_PROFILE_LABELS[day.manualWeatherProfile],
      profile_source: "manual_override"
    }
  );
}

export type WeatherSummary = {
  profile: WeatherProfile;
  label: string;
  temperatureLabel: string;
  /** Set when the figures are not a live forecast. */
  sourceLabel: string | null;
};

export function summariseWeather(day: DayWeather): WeatherSummary {
  const forecast = forecastFor(day);
  const profile = weatherProfileFor(day);

  return {
    profile,
    label: forecast?.profile_label ?? WEATHER_PROFILE_LABELS[profile],
    temperatureLabel: forecast
      ? formatForecastTemperature(forecast)
      : `${TYPICAL_TEMPERATURE[profile]}°C`,
    sourceLabel: forecast ? forecastSourceLabel(forecast) : null
  };
}

function formatForecastTemperature(forecast: LocalWeatherContext): string {
  const { current_temperature_c: current, temp_min_c: low, temp_max_c: high } = forecast;
  if (current != null) return `${Math.round(current)}°C`;
  if (low != null && high != null) return `${Math.round(low)} to ${Math.round(high)}°C`;
  const only = high ?? low;
  return only != null ? `${Math.round(only)}°C` : "";
}

function forecastSourceLabel(forecast: LocalWeatherContext): string | null {
  switch (forecast.profile_source) {
    case "snapshot":
      return "saved forecast";
    case "historical_fallback":
      return "estimate";
    case "manual_override":
      return "chosen by you";
    default:
      return null;
  }
}
