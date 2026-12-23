import { z } from "zod";
import {
  firedRuleSchema,
  outfitInsightSchema,
  type FiredRule,
  type OutfitInsight
} from "@/lib/domain/outfits";

/** Looks saved before December 2026 can hold their rules under either of the last two keys. */
const FIRED_RULE_KEYS = ["fired_rules", "rules", "firedRules"] as const;

/** Builds the explanation saved with a look. Every save goes through here, so there is one shape. */
export function buildOutfitExplanation(
  outfit: { firedRules: FiredRule[]; insights: OutfitInsight[] },
  extra: Record<string, unknown> = {}
): Record<string, unknown> {
  return { ...extra, fired_rules: outfit.firedRules, insights: outfit.insights };
}

/** Reads a saved explanation, whichever key its rules were saved under. */
export function readOutfitExplanation(explanation: Record<string, unknown> | null | undefined): {
  firedRules: FiredRule[];
  insights: OutfitInsight[];
} {
  const key = FIRED_RULE_KEYS.find((candidate) => explanation?.[candidate] !== undefined);
  return {
    firedRules: key ? z.array(firedRuleSchema).safeParse(explanation?.[key]).data ?? [] : [],
    insights: z.array(outfitInsightSchema).safeParse(explanation?.insights).data ?? []
  };
}
