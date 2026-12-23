import { chipsFromOutfit, ReasonStrip } from "@/components/reason-strip";
import type { GeneratedOutfit } from "@/lib/domain/outfits";

/** Explains a look. It shows nothing for one put together by hand. */
export function LookReasons({ outfit }: { outfit: GeneratedOutfit }) {
  const chips = chipsFromOutfit(outfit);
  const insights = outfit.insights.slice(0, 2);

  if (!chips.length && !insights.length && !outfit.explanation) return null;

  return (
    <section>
      <h3 className="pb-s14 text-statement text-ink">why it works</h3>
      {chips.length ? (
        <ReasonStrip chips={chips} />
      ) : (
        <dl className="flex flex-col gap-s14">
          {insights.map((insight, index) => (
            <div key={`${insight.key}-${index}`}>
              <dt className="text-body text-ink">{insight.title}</dt>
              <dd className="pt-s4 text-body text-slate">{insight.body}</dd>
            </div>
          ))}
        </dl>
      )}
      {outfit.explanation ? <p className="pt-s14 text-body text-slate">{outfit.explanation}</p> : null}
    </section>
  );
}
