import { formatAud, formatWearCount } from "./format";

/** The response from GET /v1/price-guide. See the Pricing section of the marketplace spec. */
export type PriceGuideData = {
  basis: "sold" | "asking" | "insufficient";
  low_cents: number | null;
  high_cents: number | null;
  sample_size: number;
  ask_position: "below" | "within" | "above" | null;
  reasons: string[];
  paid_cents: number | null;
  wear_count: number | null;
  cost_per_wear_cents: number | null;
};

export type PriceGuideProps = {
  guide: PriceGuideData;
  /** The price to mark on the track. */
  askCents?: number | null;
  /**
   * Who is reading. What the seller paid, and the cost per wear that would reveal
   * it, show to the seller only.
   */
  audience: "seller" | "buyer";
  /** Fades the figures while new ones load, without moving anything. */
  pending?: boolean;
  as?: "h2" | "h3" | "h4";
};

/** The API gives a range only from this many sales, or this many asking prices. */
const MINIMUM_SAMPLE = 5;

/**
 * What similar pieces sell for. It always states how many pieces the range rests
 * on and whether they are sales or asking prices, and it shows no range without
 * enough of them.
 */
export function PriceGuide({ guide, askCents = null, audience, pending = false, as: Heading = "h3" }: PriceGuideProps) {
  const { basis, low_cents: low, high_cents: high, sample_size: sample } = guide;
  const hasRange = basis !== "insufficient" && low !== null && high !== null;

  return (
    <section
      aria-label="price guide"
      aria-busy={pending || undefined}
      className={`border-y border-line-section py-s20 transition-opacity ${pending ? "opacity-60" : ""}`}
    >
      {hasRange ? (
        <>
          <Heading className="text-body font-normal text-slate">
            {basis === "sold" ? "similar pieces sold for" : "similar pieces are listed for"}
          </Heading>
          <p className="pt-s8 text-numeral-md text-ink">
            {low === high ? formatAud(low) : `${formatAud(low)} to ${formatAud(high)}`}
          </p>
          <Track low={low} high={high} ask={askCents} audience={audience} />
          {askCents !== null && guide.ask_position ? (
            <p className="pt-s14 text-body text-ink">
              {audience === "seller" ? "Your ask" : "The ask"} of {formatAud(askCents)} is {guide.ask_position} this range.
            </p>
          ) : null}
          <p className="pt-s4 text-body text-slate">
            {basis === "sold"
              ? `Based on ${sample} sold prices. The range is the middle half of them.`
              : `Based on ${sample} asking prices, not sales. The range is the middle half of them, and pieces often sell for less.`}
          </p>
        </>
      ) : (
        <>
          <Heading className="text-statement text-ink">not enough local sales yet</Heading>
          <p className="pt-s8 text-body text-slate">
            {sample === 0
              ? "There are no sold or asking prices for similar pieces so far."
              : `There ${sample === 1 ? "is 1 similar piece" : `are ${sample} similar pieces`} so far, counting sold and asking prices.`}{" "}
            A range needs at least {MINIMUM_SAMPLE} sales or {MINIMUM_SAMPLE} asking prices.
          </p>
        </>
      )}

      {/* The reasons repeat parts of the summary above, so they wait until someone asks. */}
      {hasRange && guide.reasons.length ? (
        <details className="pt-s8">
          <summary className="flex min-h-8 w-fit cursor-pointer list-none items-center gap-s4 rounded-control text-meta font-medium text-oxblood underline underline-offset-4 pointer-coarse:min-h-11 [&::-webkit-details-marker]:hidden">
            how this was worked out
          </summary>
          <ul className="flex flex-col gap-s4 pt-s4 text-meta text-ink-meta">
            {guide.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </details>
      ) : null}

      <OwnerFacts guide={guide} audience={audience} />
    </section>
  );
}

function Track({ low, high, ask, audience }: { low: number; high: number; ask: number | null; audience: "seller" | "buyer" }) {
  const lowest = Math.min(low, ask ?? low);
  const highest = Math.max(high, ask ?? high);
  const margin = Math.max((highest - lowest) * 0.2, highest * 0.05, 1);
  const start = Math.max(0, lowest - margin);
  const end = highest + margin;
  const place = (cents: number) => ((cents - start) / (end - start)) * 100;

  // The sentences around the track say everything it shows, so it is hidden from
  // assistive technology rather than described twice.
  return (
    <div aria-hidden="true" data-testid="price-track" className={ask === null ? "py-s14" : "pb-s14 pt-s32"}>
      <div className="relative h-3">
        <div className="absolute inset-x-0 top-1/2 h-px bg-line-control" />
        <div
          data-testid="price-band"
          className="absolute inset-y-0 min-w-1 bg-blush"
          style={{ left: `${place(low)}%`, width: `${place(high) - place(low)}%` }}
        />
        {ask !== null ? (
          <div data-testid="price-marker" className="absolute -inset-y-[5px] w-0.5 -translate-x-1/2 bg-oxblood" style={{ left: `${place(ask)}%` }}>
            <span
              className="absolute bottom-full left-1/2 whitespace-nowrap pb-s4 text-meta font-medium text-oxblood"
              style={{ transform: `translateX(-${place(ask)}%)` }}
            >
              {audience === "seller" ? "your ask" : "the ask"}
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function OwnerFacts({ guide, audience }: { guide: PriceGuideData; audience: "seller" | "buyer" }) {
  const facts = [
    audience === "seller" && guide.paid_cents !== null ? `you paid ${formatAud(guide.paid_cents)}` : null,
    guide.wear_count !== null ? formatWearCount(guide.wear_count) : null,
    audience === "seller" && guide.cost_per_wear_cents !== null
      ? `${formatAud(guide.cost_per_wear_cents)} per wear`
      : null
  ].filter((fact): fact is string => fact !== null);

  if (!facts.length) return null;
  return (
    <p className="pt-s14 text-meta text-ink-meta">
      {facts.join(" · ")}
      {audience === "seller" && guide.paid_cents !== null ? ". Only you can see what you paid." : ""}
    </p>
  );
}
