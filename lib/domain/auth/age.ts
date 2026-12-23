/** The youngest age for an account. Local buying and selling has its own, higher limit. */
export const MINIMUM_ACCOUNT_AGE = 16;

export const ACCOUNT_AGE_MESSAGE = `You need to be ${MINIMUM_ACCOUNT_AGE} or over to have a Garderobe account.`;

const OLDEST_PLAUSIBLE_AGE = 120;

/** Today's date in Adelaide as YYYY-MM-DD, whatever time zone the server uses. */
export function todayInAdelaide(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Adelaide",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(now);
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/**
 * Whole years between two YYYY-MM-DD dates, or null when the date of birth is
 * not a real date, is in the future or is implausibly long ago. Someone born
 * on 29 February has their birthday on 1 March in a year without that day.
 */
export function ageOn(dateOfBirth: string, today: string): number | null {
  if (!isCalendarDate(dateOfBirth) || dateOfBirth > today) return null;

  const years = Number(today.slice(0, 4)) - Number(dateOfBirth.slice(0, 4));
  const hadBirthday = today.slice(5) >= dateOfBirth.slice(5);
  const age = hadBirthday ? years : years - 1;
  return age <= OLDEST_PLAUSIBLE_AGE ? age : null;
}

export function checkAccountAge(dateOfBirth: string, now?: Date): "allowed" | "under_age" | "invalid" {
  const age = ageOn(dateOfBirth, todayInAdelaide(now));
  if (age === null) return "invalid";
  return age >= MINIMUM_ACCOUNT_AGE ? "allowed" : "under_age";
}
