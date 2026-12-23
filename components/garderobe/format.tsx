/** Shared formatting for Garderobe primitives. Every function is deterministic on server and client. */

/** Formats integer cents as Australian dollars, such as A$95 or A$4.40. */
export function formatAud(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const absolute = Math.abs(Math.round(cents));
  const dollars = Math.floor(absolute / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const remainder = absolute % 100;
  return `${sign}A$${dollars}${remainder ? `.${remainder.toString().padStart(2, "0")}` : ""}`;
}

/** Reads what a person types into a money field. Returns null when it is not an amount. */
export function parseAudToCents(text: string): number | null {
  const cleaned = text.trim().replace(/^A?\$/i, "").replace(/[,\s]/g, "");
  if (!/^(\d+\.?\d{0,2}|\.\d{1,2})$/.test(cleaned)) return null;
  const cents = Math.round(Number(cleaned) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

/** Turns a wear count into words. A null count means the seller has not shared it. */
export function formatWearCount(count: number): string {
  if (count <= 0) return "never worn";
  if (count === 1) return "worn once";
  if (count === 2) return "worn twice";
  return `worn ${count} times`;
}

/**
 * Splits a timestamp into a time and a day in one fixed time zone. The strings are
 * assembled from parts because browsers and Node disagree about the space before "pm".
 */
export function formatMeetingTime(at: string, timeZone: string): { time: string; day: string } | null {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-AU", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    weekday: "long",
    day: "numeric",
    month: "long"
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value.toLowerCase() ?? "";
  return {
    time: `${get("hour")}:${get("minute")} ${get("dayPeriod")}`,
    day: `${get("weekday")} ${get("day")} ${get("month")}`
  };
}
