import { PageSection } from "@/components/garderobe/templates";
import type { UnlockScore } from "@/lib/domain/outfits/unlock";

/** One missing piece and how many more looks it would open up. */
export function UnlockCard({ score }: { score: UnlockScore }) {
  return (
    <PageSection title={`one ${score.label.toLowerCase()} away`}>
      <p className="text-statement text-ink">
        {score.unlock_count === 1 ? "It would open up 1 more look." : `It would open up ${score.unlock_count} more looks.`}
      </p>
      <p className="max-w-reading pt-s8 text-body text-slate">{score.reasoning}</p>
      <p className="pt-s8 text-meta text-ink-meta">
        {score.source === "lookbook" ? "From a look in your lookbook" : "From a trend you match"}
      </p>
    </PageSection>
  );
}
