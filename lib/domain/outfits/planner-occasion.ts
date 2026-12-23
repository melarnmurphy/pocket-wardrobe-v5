/** The occasions the planner offers. The label is what is saved with a look. */
export const PRIMARY_EVENT_OPTIONS = [
  { key: "work_day", label: "Work Day" },
  { key: "office_day", label: "Office Day" },
  { key: "casual_day", label: "Casual Day" },
  { key: "travel_day", label: "Travel Day" },
  { key: "dinner", label: "Dinner" },
  { key: "event", label: "Event" },
  { key: "weekend", label: "Weekend" },
  { key: "custom", label: "Custom" }
] as const;

export type PrimaryEventKey = (typeof PRIMARY_EVENT_OPTIONS)[number]["key"];

export const DRESS_CODE_OPTIONS = [
  { value: "any", label: "Any" },
  { value: "casual", label: "Casual" },
  { value: "smart_casual", label: "Smart casual" },
  { value: "business_casual", label: "Business casual" },
  { value: "formal", label: "Formal" },
  { value: "black_tie", label: "Black tie" }
] as const;

export type ParsedOccasion = {
  /** The first occasion as it was typed. */
  primaryText: string;
  /** The matching offered occasion, or an empty string. */
  primaryLabel: string;
  isCustomPrimary: boolean;
  secondaryLabels: string[];
};

/** A day keeps its occasions as one string, such as "Work Day + Dinner". */
export function parseOccasion(occasion: string): ParsedOccasion {
  const parts = occasion
    .split(" + ")
    .map((part) => part.trim())
    .filter(Boolean);
  const primaryText = parts[0] ?? "";
  const primaryLabel =
    PRIMARY_EVENT_OPTIONS.find((option) => option.label === primaryText)?.label ?? "";

  return {
    primaryText,
    primaryLabel,
    isCustomPrimary: primaryText === "Custom" || (Boolean(primaryText) && !primaryLabel),
    secondaryLabels: parts.slice(1)
  };
}

export function formatOccasionText(primaryText: string, secondaryLabels: string[]): string {
  return [primaryText, ...secondaryLabels]
    .map((label) => label.trim())
    .filter(Boolean)
    .join(" + ");
}

/** Chooses the main occasion. The same label cannot also be an extra occasion. */
export function choosePrimaryEvent(occasion: string, key: PrimaryEventKey): string {
  const { secondaryLabels } = parseOccasion(occasion);
  const label = PRIMARY_EVENT_OPTIONS.find((option) => option.key === key)?.label ?? "";
  return formatOccasionText(
    label,
    secondaryLabels.filter((secondary) => secondary !== label)
  );
}

/** Adds an extra occasion, or removes it when it is already there. */
export function toggleSecondaryEvent(occasion: string, label: string): string {
  const { primaryText, secondaryLabels } = parseOccasion(occasion);
  return formatOccasionText(
    primaryText,
    secondaryLabels.includes(label)
      ? secondaryLabels.filter((secondary) => secondary !== label)
      : [...secondaryLabels, label]
  );
}

export function formatDressCode(value: string): string {
  return !value || value === "any" ? "Any" : value.replaceAll("_", " ");
}
