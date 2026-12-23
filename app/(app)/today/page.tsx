import { Suspense } from "react";
import { AuthenticationError } from "@/lib/auth";
import { greetingForHour, MARKET_TIME_ZONE, marketTime } from "@/lib/domain/market-time";
import { pickOwnedTrend } from "@/lib/domain/outfits/appeal";
import { recentOutfitGarmentIds } from "@/lib/domain/outfits/recent-wears";
import {
  listSavedOutfits,
  listUserTrendMatchesWithSignals
} from "@/lib/domain/outfits/service";
import { suggestTodayOutfit } from "@/lib/domain/outfits/today";
import { listStyleRules } from "@/lib/domain/style-rules/service";
import { listWardrobeGarments } from "@/lib/domain/wardrobe/service";
import { AuthRequiredCard } from "@/components/auth-required-card";
import { PageHeader } from "@/components/garderobe";
import { PageFrame } from "@/components/garderobe/templates";
import { OwnedTrendCard } from "@/components/owned-trend-card";
import { TodayOutfitCard } from "@/components/today-outfit-card";
import { ClosetUnlockSection } from "@/app/wardrobe/(closet)/closet-unlock-section";
import { WardrobeSnapshot } from "@/components/wardrobe-snapshot";
import { WardrobeInsights } from "@/components/wardrobe-insights";

export const metadata = {
  title: "Today"
};

export default async function TodayPage() {
  try {
    const [garments, styleRules, trendMatches, savedOutfits] = await Promise.all([
      listWardrobeGarments(),
      listStyleRules(),
      listUserTrendMatchesWithSignals(),
      listSavedOutfits()
    ]);
    const now = new Date();
    const todayOutfit = suggestTodayOutfit({
      garments,
      styleRules,
      recentOutfitGarmentIds: recentOutfitGarmentIds(savedOutfits, now.getTime()),
      nowMs: now.getTime()
    });
    const ownedTrend = pickOwnedTrend(trendMatches);

    return (
      <PageFrame>
        <PageHeader
          title={greetingForHour(marketTime(now).hour)}
          summary={now.toLocaleDateString("en-AU", {
            weekday: "long",
            day: "numeric",
            month: "long",
            timeZone: MARKET_TIME_ZONE
          })}
        />
        <div className="pt-s32">
          <TodayOutfitCard outfit={todayOutfit} />
          <WardrobeSnapshot garments={garments} />
          <WardrobeInsights garments={garments} />
          {ownedTrend ? <OwnedTrendCard match={ownedTrend} /> : null}
          <Suspense fallback={null}>
            <ClosetUnlockSection />
          </Suspense>
        </div>
      </PageFrame>
    );
  } catch (error) {
    if (error instanceof AuthenticationError) {
      return (
        <AuthRequiredCard
          next="/today"
          title="sign in to see what to wear today"
          description="Your wardrobe is private to you. Sign in and you will come straight back here."
        />
      );
    }
    throw error;
  }
}
