import Link from "next/link";
import type { Route } from "next";
import { CutoutTile, EmptyState, HairlineListRow, PillLink } from "@/components/garderobe";
import { formatWearDate } from "@/components/wardrobe/recent-wears";
import { RestorePieceButton } from "@/components/wardrobe/restore-piece-button";
import { pieceName } from "@/lib/domain/wardrobe/insights";
import { isCentredCategory } from "@/lib/domain/wardrobe/piece";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";

/** Pieces that have left the wardrobe, each with a way back. */
export function ArchivedPieces({
  garments,
  restoreAction
}: {
  garments: GarmentListItem[];
  restoreAction: (garmentId: string) => Promise<void>;
}) {
  if (!garments.length) {
    return (
      <EmptyState
        title="nothing archived"
        description="When you let a piece go, it moves here with its wear history, and you can bring it back."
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
              meta={[
                garment.archive_reason,
                `${garment.wear_count} ${garment.wear_count === 1 ? "wear" : "wears"}`,
                garment.archived_at ? formatWearDate(garment.archived_at) : null
              ]
                .filter(Boolean)
                .join(" · ")}
              trailing={
                <RestorePieceButton
                  garmentId={garment.id as string}
                  name={name}
                  restoreAction={restoreAction}
                  variant="secondary"
                  fullWidth={false}
                />
              }
            />
          </li>
        );
      })}
    </ul>
  );
}
