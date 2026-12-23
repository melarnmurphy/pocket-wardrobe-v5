import type { GeneratedOutfit } from "@/lib/domain/outfits";

export type ReasonChip = { label: string };

const MAX_REASONS = 3;

/**
 * Up to two rules that the look follows, with one about the weather first, then a reason from the
 * page itself. A look saved earlier can hold a weather note that no rule stands behind, so the
 * label is always the rule and never the note.
 */
export function chipsFromOutfit(outfit: GeneratedOutfit, extra?: string[]): ReasonChip[] {
  const labels = [
    outfit.insights.find((insight) => insight.key === "weather")?.tags[0],
    ...outfit.firedRules.slice(0, 2).map((rule) => rule.description)
  ];
  const reasons = [...new Set(labels.filter((label): label is string => Boolean(label)))].slice(0, 2);

  return [...reasons, extra?.[0]]
    .filter((label): label is string => Boolean(label))
    .slice(0, MAX_REASONS)
    .map((label) => ({ label }));
}

/** Why a look was suggested, as short lines divided by hairlines. */
export function ReasonStrip({ chips }: { chips: ReasonChip[] }) {
  if (!chips.length) return null;

  return (
    <ul aria-label="why it works" className="border-y border-line">
      {chips.map((chip) => (
        <li key={chip.label} className="border-b border-line py-s8 text-body text-slate last:border-b-0">
          {chip.label}
        </li>
      ))}
    </ul>
  );
}
