import type { GeneratedOutfit } from "@/lib/domain/outfits";
import { describeMissing } from "@/lib/domain/outfits/composition";
import { pieceName } from "@/lib/domain/wardrobe/insights";

const LIST = new Intl.ListFormat("en-AU");

/** What a look was built around, what it still needs and which chosen pieces it left out. */
export function LookNotes({ outfit }: { outfit: GeneratedOutfit }) {
  const builtAround = outfit.garments.filter((garment) => outfit.built_around?.includes(garment.id));
  const notes = [
    builtAround.length ? `Built around your ${LIST.format(builtAround.map(pieceName))}.` : null,
    ...(outfit.left_out ?? []).map((piece) => piece.message),
    outfit.missing?.length ? `This look still needs ${describeMissing(outfit.missing)}.` : null
  ].filter((note): note is string => note !== null);

  if (!notes.length) return null;

  return (
    <div className="flex flex-col gap-s4 pt-s20">
      {notes.map((note, index) => (
        <p key={index} className="text-body text-slate">
          {note}
        </p>
      ))}
    </div>
  );
}
