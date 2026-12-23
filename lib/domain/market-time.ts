/** Garderobe is for South Australia, and its servers run on UTC, which is about ten hours behind it. */
export const MARKET_TIME_ZONE = "Australia/Adelaide";

export type MarketTime = { dateIso: string; hour: number };

/** The date and hour in Adelaide, so that "today" is the same on the server and in the browser. */
export function marketTime(now: Date): MarketTime {
  const parts = new Intl.DateTimeFormat("en-AU", {
    timeZone: MARKET_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23"
  }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return { dateIso: `${get("year")}-${get("month")}-${get("day")}`, hour: Number(get("hour")) };
}

export function greetingForHour(hour: number): string {
  if (hour < 12) return "good morning";
  return hour < 18 ? "good afternoon" : "good evening";
}
