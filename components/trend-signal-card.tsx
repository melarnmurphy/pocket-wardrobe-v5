import Link from "next/link";
import type { Route } from "next";
import type { TrendMatchWithSignal } from "@/app/trends/actions";
import type { UnlockScore } from "@/lib/domain/outfits/unlock";
import { Tag } from "@/components/garderobe";
import { trendPhaseLabel } from "@/components/trend-labels";
import { TrendSparkline } from "@/components/trend-sparkline";

type MatchReasoning = {
  match_reason?: string;
  attributes_matched?: string[];
  cited_example?: { label: string; local?: boolean; city?: string | null; region?: string | null };
};

/** One trend, with the reason it matched and the sources it came from. */
export function TrendSignalCard({ item, unlockScore }: { item: TrendMatchWithSignal; unlockScore?: UnlockScore }) {
  const { match, signal } = item;
  const reasoning = match.reasoning_json as MatchReasoning;
  const score = Math.round(match.score * 100);
  const status = signal.latest_metric?.status || signal.trend_status;
  const phase = trendPhaseLabel(status);
  const kind = [signal.family || signal.trend_type.replaceAll("_", " "), signal.subfamily, signal.season];
  const cited = match.match_type === "missing_piece" ? reasoning.cited_example : undefined;
  const movement = signal.metrics_30d
    .map((metric) => metric.composite_score ?? metric.search_interest ?? null)
    .filter((value): value is number => value !== null);

  return (
    <article className="border-t border-line-section pt-s20">
      <div className="flex items-start justify-between gap-s14">
        <h3 className="text-statement text-ink">
          <Link href={`/trends/${signal.id}` as Route} className="text-ink hover:text-oxblood">
            {(signal.canonical_label || signal.label).toLowerCase()}
          </Link>
        </h3>
        {phase ? <Tag className="shrink-0">{phase}</Tag> : null}
      </div>
      <p className="pt-s4 text-meta text-ink-meta">{kind.filter(Boolean).join(" · ")}</p>

      <div className="flex items-center gap-s14 pt-s14">
        <div aria-hidden="true" className="h-[3px] flex-1 overflow-hidden rounded-pill bg-line-section">
          <div className="h-full rounded-pill bg-oxblood" style={{ width: `${score}%` }} />
        </div>
        <p className="text-meta font-medium text-oxblood">{score}% match</p>
      </div>

      {reasoning.match_reason ? <p className="pt-s14 text-body text-slate">{reasoning.match_reason}</p> : null}
      {unlockScore ? (
        <p className="pt-s8 text-body text-ink">
          Adding it unlocks {unlockScore.unlock_count} outfit{unlockScore.unlock_count === 1 ? "" : "s"}.
        </p>
      ) : null}

      <dl>
        {reasoning.attributes_matched?.length ? (
          <Fact term="what matched">{reasoning.attributes_matched.join(", ")}</Fact>
        ) : null}
        {cited ? (
          <Fact term={cited.local ? "an example near you" : "an example"}>
            {[cited.label, cited.city, cited.region].filter(Boolean).join(", ")}
          </Fact>
        ) : null}
        {signal.entities.length > 0 ? (
          <Fact term="seen in">{signal.entities.map((entity) => entity.label).join(", ")}</Fact>
        ) : null}
        {signal.trend_colour ? (
          <Fact term="colour">
            <span className="inline-flex items-center gap-s8">
              <span
                aria-hidden="true"
                className="size-4 rounded-full border border-line-section"
                style={{ backgroundColor: signal.trend_colour.canonical_hex }}
              />
              {signal.trend_colour.source_label || signal.trend_colour.family || signal.trend_colour.source_name}
            </span>
          </Fact>
        ) : null}
      </dl>

      <div className="pt-s14">
        <p className="pb-s4 text-meta text-ink-meta">
          the last 30 days
          {signal.score_30d_delta != null
            ? `, ${signal.score_30d_delta > 0 ? "up" : "down"} ${Math.abs(signal.score_30d_delta * 100).toFixed(1)}%`
            : ""}
        </p>
        <TrendSparkline values={movement} status={status} />
      </div>

      <SourceTrail signal={signal} />
    </article>
  );
}

function Fact({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-s20 border-b border-line py-s8 text-meta first:mt-s14">
      <dt className="shrink-0 text-ink-meta">{term}</dt>
      <dd className="text-right text-ink">{children}</dd>
    </div>
  );
}

function SourceTrail({ signal }: { signal: TrendMatchWithSignal["signal"] }) {
  const colour = signal.trend_colour;
  const sources = signal.sources.length
    ? signal.sources.map((source) => ({ name: source.source_name, url: source.source_url, title: source.title }))
    : colour?.source_url
      ? [{ name: colour.source_name, url: colour.source_url, title: undefined }]
      : [];
  const lastSeen = signal.last_seen_at ? formatShortDate(signal.last_seen_at) : null;

  return (
    <div className="pt-s14 text-meta text-ink-meta">
      {sources.length > 0 ? (
        <p>
          Reported by{" "}
          {sources.map((source, index) => (
            <span key={`${source.url}-${index}`}>
              {index > 0 ? ", " : ""}
              <a
                href={source.url}
                target="_blank"
                rel="noreferrer"
                title={source.title ?? undefined}
                className="inline-block py-s4 text-oxblood underline underline-offset-4 hover:text-oxblood-dark"
              >
                {source.name}
              </a>
            </span>
          ))}
        </p>
      ) : (
        <p>No source links yet.</p>
      )}
      {lastSeen ? <p>Last seen {lastSeen}</p> : null}
    </div>
  );
}

function formatShortDate(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString("en-AU", { day: "numeric", month: "short" });
}
