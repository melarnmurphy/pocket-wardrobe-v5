import { PillLink, StatBlock, StatGroup } from "@/components/garderobe";
import { PageSection } from "@/components/garderobe/templates";
import { pieceName, readWardrobeInsights } from "@/lib/domain/wardrobe/insights";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";

/** The wardrobe in three figures. */
export function WardrobeSnapshot({ garments }: { garments: GarmentListItem[] }) {
  const { pieceCount, wearCount, unworn, mostWorn } = readWardrobeInsights(garments);

  return (
    <PageSection
      title="your wardrobe"
      action={
        <PillLink href="/wardrobe" variant="secondary" size="compact" fullWidth={false}>
          open wardrobe
        </PillLink>
      }
    >
      <StatGroup>
        <StatBlock value={String(pieceCount)} label={pieceCount === 1 ? "piece" : "pieces"} />
        <StatBlock value={String(wearCount)} label={wearCount === 1 ? "wear logged" : "wears logged"} />
        <StatBlock
          value={String(unworn.length)}
          label="waiting for a first wear"
          tone={unworn.length ? "attention" : "ink"}
        />
      </StatGroup>
      {mostWorn ? (
        <p className="pt-s20 text-body text-slate">You reach for your {pieceName(mostWorn)} the most.</p>
      ) : null}
    </PageSection>
  );
}
