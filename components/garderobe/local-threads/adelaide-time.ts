/** Handovers happen in South Australia, so their times are entered and shown there. */
export const MEETING_TIME_ZONE = "Australia/Adelaide";

const wallClock = new Intl.DateTimeFormat("en-CA", {
  timeZone: MEETING_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23"
});

/** Splits an instant into the values that date and time fields take. */
export function toAdelaideFields(at: Date): { date: string; time: string } {
  const parts = Object.fromEntries(wallClock.formatToParts(at).map((part) => [part.type, part.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

/**
 * Turns a date and a time in Adelaide into an instant, whatever zone the
 * person's device is in. Returns null when either value is missing or unreadable.
 */
export function fromAdelaideFields(date: string, time: string): string | null {
  const wanted = Date.parse(`${date}T${time}:00Z`);
  if (Number.isNaN(wanted)) return null;
  // Two passes settle the offset, including on the days when daylight saving changes.
  let instant = wanted;
  for (let pass = 0; pass < 2; pass += 1) {
    const shown = toAdelaideFields(new Date(instant));
    instant += wanted - Date.parse(`${shown.date}T${shown.time}:00Z`);
  }
  return new Date(instant).toISOString();
}
