import type { UserTrendMatch } from "@/lib/domain/trends";

export type TrendMatchType = UserTrendMatch["match_type"];

/** How far through its life a trend is, in the words a person would use. */
const PHASE_LABELS: Record<string, string> = {
  candidate: "just arriving",
  emerging: "rising",
  rising: "rising",
  confirmed: "peaking",
  dominant: "peaking",
  cooling: "fading",
  flat: "over"
};

export function trendPhaseLabel(status: string | null | undefined): string | null {
  return status ? (PHASE_LABELS[status] ?? status.replaceAll("_", " ")) : null;
}

export const TREND_MATCH_LABELS: Record<TrendMatchType, string> = {
  exact_match: "on you",
  adjacent_match: "close to you",
  styling_match: "can style it",
  missing_piece: "missing piece"
};

export const TREND_SECTION_TITLES: Record<TrendMatchType, string> = {
  exact_match: "you already own these",
  adjacent_match: "close to what you own",
  styling_match: "within reach of pieces you have",
  missing_piece: "one piece away"
};
