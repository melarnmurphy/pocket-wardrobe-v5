import type { GarmentPreview } from "@/app/trends/actions";
import type { TrendStoryWithMatches } from "@/lib/domain/trends/service";
import { CutoutTile, PillLink, Tag } from "@/components/garderobe";
import { TREND_MATCH_LABELS } from "@/components/trend-labels";

const PIECES_SHOWN = 4;

/** One trend story, led by the pieces in the wardrobe that already answer it. */
export function TrendStoryCard({
  storyMatch,
  garmentPreviews
}: {
  storyMatch: TrendStoryWithMatches;
  garmentPreviews: Record<string, GarmentPreview>;
}) {
  const { story, matchingGarmentIds, bestMatchType, bestScore } = storyMatch;
  const pieces = matchingGarmentIds
    .slice(0, PIECES_SHOWN)
    .map((id) => garmentPreviews[id])
    .filter(Boolean);
  const hiddenPieces = matchingGarmentIds.length - PIECES_SHOWN;
  const credits = [...story.attributed_houses, ...story.attributed_people];
  const outfitHref = matchingGarmentIds.length
    ? `/outfits?pieces=${matchingGarmentIds.slice(0, 5).join(",")}`
    : "/outfits";

  return (
    <article className="flex flex-col border-t border-line-section pt-s20">
      {pieces.length > 0 ? (
        <ul className="grid grid-cols-4 gap-s8 pb-s20" aria-label="your pieces for this story">
          {pieces.map((piece) => (
            <li key={piece.id}>
              <CutoutTile src={piece.preview_url} alt={piece.title} sizes="(min-width: 768px) 120px, 22vw" />
            </li>
          ))}
        </ul>
      ) : null}

      <div className="flex items-start justify-between gap-s14">
        <h3 className="text-statement text-ink">{story.headline}</h3>
        {bestMatchType ? <Tag className="shrink-0">{TREND_MATCH_LABELS[bestMatchType]}</Tag> : null}
      </div>
      {story.framing ? <p className="pt-s8 text-body text-slate">{story.framing}</p> : null}
      {credits.length > 0 ? (
        <p className="pt-s8 text-meta text-ink-meta">Seen at {credits.join(", ")}</p>
      ) : null}

      <div className="mt-auto flex flex-wrap items-center justify-between gap-s14 pt-s20">
        <p className="text-meta text-ink-meta">
          {[
            story.momentum_label,
            bestScore > 0 ? `${Math.round(bestScore * 100)}% match` : "no matching pieces yet",
            hiddenPieces > 0 ? `${hiddenPieces} more of your pieces fit` : null
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <PillLink href={outfitHref} variant="secondary" size="compact" fullWidth={false}>
          build an outfit
        </PillLink>
      </div>
    </article>
  );
}
