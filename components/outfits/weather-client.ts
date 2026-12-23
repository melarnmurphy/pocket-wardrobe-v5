import type { LocalWeatherContext } from "@/lib/domain/weather";

const LOAD_FAILED = "We couldn't load the forecast. Check the place name and try again.";

/** Reads this app's weather routes. A thrown message is written for the customer. */
async function readWeather<T>(path: string, params: Record<string, string>, key: string): Promise<T> {
  const response = await fetch(`${path}?${new URLSearchParams(params)}`).catch(() => null);
  const payload = (await response?.json().catch(() => null)) as Record<string, unknown> | null;
  const value = payload?.[key];

  if (!response?.ok || !value) {
    throw new Error(LOAD_FAILED);
  }

  return value as T;
}

export function fetchWeather(params: Record<string, string>): Promise<LocalWeatherContext> {
  return readWeather("/api/weather/local", params, "weather_context");
}

/** The forecast for several dates, keyed by date. */
export function fetchWeatherForDates(
  params: Record<string, string>
): Promise<Record<string, LocalWeatherContext>> {
  return readWeather("/api/weather/local/batch", params, "weather_contexts");
}

/** Asks the browser where the person is. */
export function locatePerson(): Promise<{ latitude: string; longitude: string }> {
  return new Promise((resolve, reject) => {
    const refuse = () =>
      reject(new Error("We couldn't read your location. Allow location access, or type a suburb instead."));

    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      refuse();
      return;
    }

    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        resolve({ latitude: String(coords.latitude), longitude: String(coords.longitude) }),
      refuse,
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  });
}
