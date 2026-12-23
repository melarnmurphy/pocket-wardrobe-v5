import { CutoutTile, HairlineListRow, StatBlock } from "@/components/garderobe";
import { PageSection } from "@/components/garderobe/templates";
import { pieceName, readWardrobeInsights } from "@/lib/domain/wardrobe/insights";
import { formatPrice } from "@/lib/ui/format-price";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";

const MAX_UNWORN = 3;

/** What the wardrobe has cost, and which pieces have not been worn yet. */
export function WardrobeInsights({ garments }: { garments: GarmentListItem[] }) {
  if (garments.length === 0) return null;

  const { unworn, dearestPerWear, paidInAud } = readWardrobeInsights(garments);
  const shown = unworn.slice(0, MAX_UNWORN);
  const hasPrices = Boolean(dearestPerWear) || paidInAud > 0;

  return (
    <PageSection title="wear more, waste less">
      <div className="grid gap-s32 md:grid-cols-12 md:gap-x-s46">
        {hasPrices ? (
          <div className="flex flex-wrap gap-x-s46 gap-y-s32 md:col-span-5 md:flex-col">
            {dearestPerWear ? (
              <StatBlock
                value={formatPrice(Math.round(dearestPerWear.cost_per_wear), dearestPerWear.purchase_currency)}
                label={`each time you wear your ${pieceName(dearestPerWear)}`}
                note="Your highest cost per wear. It falls every time you wear it."
              />
            ) : null}
            {paidInAud > 0 ? (
              <StatBlock value={formatPrice(Math.round(paidInAud))} label="paid for the pieces with a price" />
            ) : null}
          </div>
        ) : null}
        <div className={hasPrices ? "md:col-span-7" : "md:col-span-12"}>
          {shown.length ? (
            shown.map((garment, index) => (
              <HairlineListRow
                key={garment.id}
                href={`/wardrobe/${garment.id}`}
                leading={<CutoutTile src={garment.preview_url} alt="" sizes="52px" />}
                title={pieceName(garment)}
                meta="not worn yet"
                last={index === shown.length - 1}
              />
            ))
          ) : (
            <p className="text-statement text-ink">Every piece has been worn at least once.</p>
          )}
        </div>
      </div>
    </PageSection>
  );
}
