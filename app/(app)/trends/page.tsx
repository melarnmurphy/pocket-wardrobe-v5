import { loadTrendsPageData } from "./actions";
import { AuthenticationError } from "@/lib/auth";
import { trendSectionOrder } from "@/lib/domain/trends/matching";
import { AuthRequiredCard } from "@/components/auth-required-card";
import { EmptyState, PageHeader, PillLink } from "@/components/garderobe";
import { ListPage, PageSection } from "@/components/garderobe/templates";
import { TREND_SECTION_TITLES } from "@/components/trend-labels";
import { TrendSignalCard } from "@/components/trend-signal-card";
import { TrendStoryCard } from "@/components/trend-story-card";

/** w3i: trends, ranked by how much of each the wardrobe already covers. */
export default async function TrendsPage() {
  try {
    const { trendMatches, storyMatches, garmentPreviews, unlockScores } = await loadTrendsPageData();

    if (storyMatches.length === 0 && trendMatches.length === 0) {
      return (
        <ListPage header={<PageHeader title="trends" />}>
          <EmptyState
            title="no trends to show yet"
            description="Trends are checked against your wardrobe as they come in. Adding more pieces gives each one more to match."
            action={
              <PillLink href="/wardrobe" fullWidth={false}>
                go to my wardrobe
              </PillLink>
            }
          />
        </ListPage>
      );
    }

    const unlockById = new Map(unlockScores.map((score) => [score.id, score]));
    const ownedCount = trendMatches.filter(({ match }) => match.match_type === "exact_match").length;
    const sourceCount = trendMatches.reduce((total, { signal }) => total + signal.sources.length, 0);

    return (
      <ListPage
        header={
          <PageHeader
            title="trends"
            summary={[
              `You already own ${ownedCount} of ${trendMatches.length} trend${trendMatches.length === 1 ? "" : "s"}`,
              `${sourceCount} source${sourceCount === 1 ? "" : "s"} read`
            ].join(" · ")}
            actions={
              <PillLink href="/trends/search" variant="secondary" size="compact" fullWidth={false}>
                search trends
              </PillLink>
            }
          />
        }
      >
        {storyMatches.length > 0 ? (
          <PageSection title="moving right now">
            <TrendGrid>
              {storyMatches.map((storyMatch) => (
                <TrendStoryCard
                  key={storyMatch.story.id ?? storyMatch.story.headline}
                  storyMatch={storyMatch}
                  garmentPreviews={garmentPreviews}
                />
              ))}
            </TrendGrid>
          </PageSection>
        ) : null}

        {trendSectionOrder().map((matchType) => {
          const items = trendMatches.filter(({ match }) => match.match_type === matchType);
          if (items.length === 0) return null;
          return (
            <PageSection
              key={matchType}
              title={TREND_SECTION_TITLES[matchType]}
              action={<span className="text-meta text-ink-meta">{items.length}</span>}
            >
              <TrendGrid>
                {items.map((item) => (
                  <TrendSignalCard
                    key={`${item.match.trend_signal_id}-${matchType}`}
                    item={item}
                    unlockScore={
                      matchType === "missing_piece"
                        ? unlockById.get(item.match.id ?? item.match.trend_signal_id)
                        : undefined
                    }
                  />
                ))}
              </TrendGrid>
            </PageSection>
          );
        })}
      </ListPage>
    );
  } catch (error) {
    if (error instanceof AuthenticationError) {
      return (
        <AuthRequiredCard
          next="/trends"
          title="sign in to see your trends"
          description="Trends are matched against your own wardrobe. Sign in and you will come straight back here."
        />
      );
    }
    throw error;
  }
}

function TrendGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-x-s46 gap-y-s46 lg:grid-cols-2">{children}</div>;
}
