import type { UserTrendMatchWithSignal } from "@/lib/domain/trends";
import { matchedGarmentIds } from "@/lib/domain/outfits/appeal";
import { PillLink, Tag } from "@/components/garderobe";

/** A trend that the wardrobe already covers, with a way to wear it. */
export function OwnedTrendCard({ match }: { match: UserTrendMatchWithSignal }) {
  const garmentIds = matchedGarmentIds(match);
  const params = new URLSearchParams({ mode: "trend", trend: match.trend_signal_id });
  if (garmentIds.length) params.set("pieces", garmentIds.join(","));

  return (
    <section className="border-y border-line-section py-s32">
      <div className="flex flex-wrap items-center justify-between gap-x-s20 gap-y-s8">
        <h2 className="text-section text-ink">you already own {match.trend_signal.label.toLowerCase()}</h2>
        <Tag>{match.match_type === "exact_match" ? "on you" : "close to you"}</Tag>
      </div>
      <p className="pt-s8 text-body text-slate">
        Style it from pieces already in your wardrobe. The planner keeps those pieces in the look.
      </p>
      <div className="pt-s20">
        <PillLink href={`/outfits?${params.toString()}`} variant="secondary" size="compact" fullWidth={false}>
          style it
        </PillLink>
      </div>
    </section>
  );
}
