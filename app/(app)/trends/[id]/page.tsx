import { notFound } from "next/navigation";
import { loadTrendsPageData, getTrendFollowStateAction } from "@/app/trends/actions";
import { FollowTrendButton } from "./follow-trend-button";
import { listWardrobeGarments } from "@/lib/domain/wardrobe/service";
import { listStyleRules } from "@/lib/domain/style-rules/service";
import { unlockCountForCandidate } from "@/lib/domain/outfits/unlock";
import { getUserEntitlements, hasPaidPlan } from "@/lib/domain/entitlements/service";
import { getBillingStatus } from "@/lib/domain/billing/service";
import { AuthenticationError } from "@/lib/auth";
import { AuthRequiredCard } from "@/components/auth-required-card";
import { PageHeader, StatBlock, Tag } from "@/components/garderobe";
import { PageFrame, PageSection } from "@/components/garderobe/templates";
import { PaywallGate } from "@/components/garderobe/account/paywall-gate";
import { trendPhaseLabel } from "@/components/trend-labels";

/** 2b: a trend, how covered you already are, and what's missing. */
export default async function TrendDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const { trendMatches } = await loadTrendsPageData();
    const entry = trendMatches.find((item) => item.signal.id === id);

    if (!entry) {
      notFound();
    }

    const { signal, match } = entry;
    const [garments, styleRules, entitlements, isFollowed] = await Promise.all([
      listWardrobeGarments(),
      listStyleRules(),
      getUserEntitlements(),
      getTrendFollowStateAction(signal.id ?? id)
    ]);

    const attrs = (signal.normalized_attributes_json ?? {}) as Record<string, unknown>;
    const category = typeof attrs.category === "string" ? attrs.category : signal.label;
    const colour =
      typeof attrs.family === "string"
        ? attrs.family
        : typeof attrs.colour === "string"
          ? attrs.colour
          : null;

    const unlockCount =
      match.match_type === "missing_piece"
        ? unlockCountForCandidate(garments, styleRules, {
            id: `trend-${signal.id}`,
            title: signal.label,
            category,
            subcategory: null,
            primary_colour_family: colour
          })
        : 0;

    const phase = trendPhaseLabel(signal.trend_status);
    const coverage =
      match.match_type === "exact_match"
        ? "you already own this"
        : match.match_type === "missing_piece"
          ? `adding ${category} unlocks ${unlockCount} look${unlockCount === 1 ? "" : "s"}`
          : "close to pieces you already own";

    return (
      <PageFrame width="reading">
        <PageHeader
          title={(signal.canonical_label || signal.label).toLowerCase()}
          back={{ href: "/trends", label: "trends" }}
        />
        {phase || signal.region ? (
          <div className="flex flex-wrap gap-s8 pt-s14">
            {phase ? <Tag tone="strong">{phase}</Tag> : null}
            {signal.region ? <Tag>{signal.region}</Tag> : null}
          </div>
        ) : null}

        <div className="py-s32">
          <FollowTrendButton trendSignalId={signal.id ?? id} initiallyFollowed={isFollowed} />
        </div>

        <PaywallGate
          unlocked={hasPaidPlan(entitlements)}
          feature="trend_calls"
          teaserLabel="see how covered you are for this trend"
          upgradeUrl={getBillingStatus().upgradeUrl}
        >
          <PageSection title="how covered you are">
            <StatBlock size="lg" value={`${Math.round(match.score * 100)}%`} label={coverage} />
          </PageSection>
        </PaywallGate>
      </PageFrame>
    );
  } catch (error) {
    if (error instanceof AuthenticationError) {
      return (
        <AuthRequiredCard
          next={`/trends/${id}`}
          title="sign in to see this trend"
          description="Trends are matched against your own wardrobe. Sign in and you will come straight back here."
        />
      );
    }

    throw error;
  }
}
