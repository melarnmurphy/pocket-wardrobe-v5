import { AuthenticationError } from "@/lib/auth";
import { getAccountProfile } from "@/lib/domain/account/service";
import { listWardrobeGarments } from "@/lib/domain/wardrobe/service";
import { listSavedOutfits } from "@/lib/domain/outfits/service";
import { listLookbookEntries } from "@/lib/domain/lookbook/service";
import { listStyleRules } from "@/lib/domain/style-rules/service";
import { recentOutfitGarmentIds } from "@/lib/domain/outfits/recent-wears";
import { suggestTodayOutfit } from "@/lib/domain/outfits/today";
import { marketTime } from "@/lib/domain/market-time";
import { resolveWeatherProvider } from "@/lib/domain/weather/service";
import { AuthRequiredCard } from "@/components/auth-required-card";
import { PageFrame, PageSection } from "@/components/garderobe/templates";
import { OutfitPlanner } from "@/components/outfit-planner";
import { SavedLooks } from "@/components/outfits/saved-looks";

export default async function OutfitsPage({
  searchParams
}: {
  searchParams: Promise<{ pieces?: string | string[]; trend?: string }>;
}) {
  const params = await searchParams;

  try {
    const [garments, savedOutfits, lookbookEntries, accountProfile, styleRules] = await Promise.all([
      listWardrobeGarments(),
      listSavedOutfits(),
      listLookbookEntries(),
      getAccountProfile(),
      listStyleRules()
    ]);
    const now = new Date();
    const todayOutfit = suggestTodayOutfit({
      garments,
      styleRules,
      recentOutfitGarmentIds: recentOutfitGarmentIds(savedOutfits, now.getTime()),
      nowMs: now.getTime()
    });

    return (
      <PageFrame>
        <OutfitPlanner
          // A new request from the address starts the planner again, so its panel opens.
          key={`${params.pieces ?? ""}:${params.trend ?? ""}`}
          todayIso={marketTime(now).dateIso}
          defaultWeatherProvider={resolveWeatherProvider()}
          wardrobeItems={garments}
          lookbookEntries={lookbookEntries}
          savedOutfits={savedOutfits}
          preferredLocation={accountProfile.preferred_location}
          chosenPieces={params.pieces?.toString() ?? null}
          trendSignalId={params.trend ?? null}
          todayOutfit={todayOutfit}
        />
        <PageSection
          title="saved looks"
          action={
            savedOutfits.length ? (
              <span className="text-meta text-ink-meta">{savedOutfits.length} saved</span>
            ) : undefined
          }
        >
          <SavedLooks besidePlanner outfits={savedOutfits} />
        </PageSection>
      </PageFrame>
    );
  } catch (error) {
    if (error instanceof AuthenticationError) {
      return (
        <AuthRequiredCard
          next="/outfits"
          title="sign in to plan your week"
          description="Your looks are private to you. Sign in and you will come straight back here."
        />
      );
    }

    throw error;
  }
}
