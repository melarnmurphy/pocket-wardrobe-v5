/** Reads the calendar date as it was sent, so a time zone never moves it to another day. */
function format(date: string, options: Intl.DateTimeFormatOptions): string {
  return new Date(`${date.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-AU", { ...options, timeZone: "UTC" });
}

/** Such as "December 2026". */
export const formatCheckMonth = (date: string) => format(date, { month: "long", year: "numeric" });

/** Such as "23 December 2026". */
export const formatCheckDay = (date: string) => format(date, { day: "numeric", month: "long", year: "numeric" });
