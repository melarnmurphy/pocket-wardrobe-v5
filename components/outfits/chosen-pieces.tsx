import { CutoutTile, HairlineListRow, TextLink } from "@/components/garderobe";
import { isCentredRole } from "@/components/outfits/look-pieces";
import { placeChosenPieces } from "@/lib/domain/outfits/composition";
import { garmentRole } from "@/lib/domain/outfits/roles";
import { pieceName } from "@/lib/domain/wardrobe/insights";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";

/** The pieces that the next look will be built around, with a reason beside any that will be left out. */
export function ChosenPieces({
  ids,
  wardrobeItems,
  onRemove
}: {
  ids: string[];
  wardrobeItems: GarmentListItem[];
  onRemove: (garmentId: string) => void;
}) {
  const { leftOut } = placeChosenPieces(ids, wardrobeItems);
  const problems = new Map(leftOut.map((piece) => [piece.garment_id, piece.message]));
  const byId = new Map(wardrobeItems.map((garment) => [garment.id, garment]));

  return (
    <section className="pb-s32">
      <h3 className="text-body text-ink">built around</h3>
      <ul>
        {ids.map((id, index) => {
          const garment = byId.get(id);
          const name = garment ? pieceName(garment) : "a missing piece";
          return (
            <li key={id}>
              <HairlineListRow
                last={index === ids.length - 1}
                leading={
                  <CutoutTile
                    src={garment?.preview_url ?? null}
                    alt=""
                    centre={garment ? isCentredRole(garmentRole(garment)) : false}
                    dimmed={problems.has(id)}
                    sizes="52px"
                  />
                }
                title={name}
                meta={problems.get(id)}
                trailing={
                  <TextLink type="button" className="h-11!" aria-label={`remove ${name}`} onClick={() => onRemove(id)}>
                    remove
                  </TextLink>
                }
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
