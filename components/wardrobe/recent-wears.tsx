import { HairlineListRow } from "@/components/garderobe";
import { MARKET_TIME_ZONE } from "@/lib/domain/market-time";
import type { GarmentDetail } from "@/lib/domain/wardrobe/service";

/** The last few wears. While they load, the space for the first one is kept. */
export function RecentWears({ wears }: { wears: GarmentDetail["recent_wear_events"] | null }) {
  return (
    <div className="min-h-[72px]" aria-busy={wears === null || undefined}>
      {wears?.length === 0 ? (
        <p className="text-body text-slate">No wears are logged yet. The first one starts the cost per wear.</p>
      ) : null}
      {wears?.map((wear, index) => (
        <HairlineListRow
          key={wear.id}
          title={wear.occasion || "worn"}
          meta={wear.notes}
          trailing={<span className="text-body text-slate">{formatWearDate(wear.worn_at)}</span>}
          last={index === wears.length - 1}
        />
      ))}
    </div>
  );
}

/** One time zone, so the server and the browser write the same date. */
export function formatWearDate(wornAt: string): string {
  const date = new Date(wornAt);
  return Number.isNaN(date.getTime())
    ? wornAt
    : date.toLocaleDateString("en-AU", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: MARKET_TIME_ZONE
      });
}
