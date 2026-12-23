import { loadTrendsPageData } from "@/app/trends/actions";
import { AuthenticationError } from "@/lib/auth";
import { AuthRequiredCard } from "@/components/auth-required-card";
import { EmptyState, HairlineListRow, PageHeader, PillLink } from "@/components/garderobe";
import { PageFrame } from "@/components/garderobe/templates";
import { TREND_MATCH_LABELS } from "@/components/trend-labels";
import { SearchTrendsForm } from "./search-form";

/** 2c: search by trend. */
export default async function TrendSearchPage({
  searchParams
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  try {
    const resolved = searchParams ? await searchParams : undefined;
    const queryParam = resolved?.q;
    const query = (Array.isArray(queryParam) ? queryParam[0] : queryParam)?.trim().toLowerCase() ?? "";

    const { trendMatches } = await loadTrendsPageData();
    const results = query
      ? trendMatches.filter(
          ({ signal }) =>
            signal.label.toLowerCase().includes(query) ||
            signal.canonical_label?.toLowerCase().includes(query)
        )
      : trendMatches;

    return (
      <PageFrame width="reading">
        <PageHeader title="search trends" back={{ href: "/trends", label: "trends" }} />
        <div className="pt-s32">
          <SearchTrendsForm defaultValue={query} />
        </div>

        {results.length ? (
          <div className="pt-s20">
            {results.map(({ signal, match }, index) => (
              <HairlineListRow
                key={signal.id}
                href={`/trends/${signal.id}`}
                title={(signal.canonical_label || signal.label).toLowerCase()}
                meta={TREND_MATCH_LABELS[match.match_type]}
                trailing={`${Math.round(match.score * 100)}% match`}
                last={index === results.length - 1}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            title={query ? `no trends match "${query}"` : "no trends to search yet"}
            description={query ? "Try a shorter word, a colour or a fabric." : undefined}
            action={
              <PillLink href="/trends" variant="secondary" fullWidth={false}>
                see every trend
              </PillLink>
            }
          />
        )}
      </PageFrame>
    );
  } catch (error) {
    if (error instanceof AuthenticationError) {
      return (
        <AuthRequiredCard
          next="/trends/search"
          title="sign in to search trends"
          description="Trends are matched against your own wardrobe. Sign in and you will come straight back here."
        />
      );
    }

    throw error;
  }
}
