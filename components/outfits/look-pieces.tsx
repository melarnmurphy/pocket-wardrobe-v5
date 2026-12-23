import { pieceName } from "@/lib/domain/wardrobe/insights";
import { CutoutTile } from "@/components/garderobe";
import type { GeneratedOutfit, OutfitItemRole } from "@/lib/domain/outfits";
import { formatOutfitRoleLabel } from "@/lib/domain/outfits/roles";

const CENTRED_ROLES: OutfitItemRole[] = ["shoes", "bag", "accessory", "jewellery"];

/** Shoes and bags sit in the middle of their tile, and clothes hang to its bottom edge. */
export function isCentredRole(role: OutfitItemRole): boolean {
  return CENTRED_ROLES.includes(role);
}

/** The pieces in one look, side by side with what each one does. */
export function LookPieces({ garments }: { garments: GeneratedOutfit["garments"] }) {
  return (
    <ul className="grid grid-cols-3 gap-x-s14 gap-y-s20 lg:grid-cols-4">
      {garments.map((garment) => {
        const name = pieceName(garment);
        return (
          <li key={garment.id} className="min-w-0">
            <CutoutTile
              src={garment.preview_url ?? null}
              alt={name}
              centre={isCentredRole(garment.role)}
              sizes="(min-width: 768px) 180px, 30vw"
            />
            <p className="pt-s8 text-item text-ink">{name}</p>
            <p className="pt-s4 text-meta text-ink-meta">{formatOutfitRoleLabel(garment).toLowerCase()}</p>
          </li>
        );
      })}
    </ul>
  );
}
