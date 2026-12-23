import Link from "next/link";
import type { Route } from "next";
import { CutoutTile, EmptyState, formatAud, HairlineListRow, PillLink } from "@/components/garderobe";
import { pieceName } from "@/lib/domain/wardrobe/insights";
import { isCentredCategory } from "@/lib/domain/wardrobe/piece";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";
import { formatPrice } from "@/lib/ui/format-price";

/** Pieces someone is thinking of parting with, each with a way to sell it nearby. */
export function LetGoList({ garments }: { garments: GarmentListItem[] }) {
  if (!garments.length) {
    return (
      <EmptyState
        title="nothing on the list"
        description="Open a piece you never reach for, then choose why. It waits here until you decide."
        action={
          <PillLink href="/wardrobe" variant="secondary" fullWidth={false}>
            go to the wardrobe
          </PillLink>
        }
      />
    );
  }

  return (
    <ul className="border-t border-line-section">
      {garments.map((garment, index) => {
        const name = pieceName(garment);
        const value = readValue(garment);
        return (
          <li key={garment.id}>
            <HairlineListRow
              last={index === garments.length - 1}
              leading={
                <CutoutTile src={garment.preview_url} alt="" centre={isCentredCategory(garment.category)} sizes="52px" />
              }
              title={
                <Link href={`/wardrobe/${garment.id}` as Route} className="text-ink hover:text-oxblood">
                  {name}
                </Link>
              }
              meta={
                <>
                  <span className="block">
                    {[garment.let_go_reason, `${garment.wear_count} ${garment.wear_count === 1 ? "wear" : "wears"}`]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  {value ? <span className="block text-slate">{value}</span> : null}
                </>
              }
              trailing={
                <PillLink
                  href={`/local/list/${garment.id}`}
                  size="compact"
                  variant="secondary"
                  fullWidth={false}
                  aria-label={`sell ${name} locally`}
                >
                  <span>
                    sell<span className="hidden sm:inline"> this locally</span>
                  </span>
                </PillLink>
              }
            />
          </li>
        );
      })}
    </ul>
  );
}

/** What was paid is a fact about the past, so it is never shown as if it were an estimate. */
function readValue(garment: GarmentListItem): string | null {
  if (garment.let_go_estimate_cents !== null && garment.let_go_estimate_cents !== undefined) {
    return `could sell for about ${formatAud(garment.let_go_estimate_cents)}`;
  }
  if (garment.purchase_price !== null && garment.purchase_price !== undefined) {
    return `you paid ${formatPrice(garment.purchase_price, garment.purchase_currency)}`;
  }
  return null;
}
