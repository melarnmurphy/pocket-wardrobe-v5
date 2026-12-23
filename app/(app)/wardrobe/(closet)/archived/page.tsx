import { undoArchiveGarmentAction } from "@/app/wardrobe/actions";
import { PageHeader, SignedOutState } from "@/components/garderobe";
import { ArchivedPieces } from "@/components/wardrobe/archived-pieces";
import { AuthenticationError } from "@/lib/auth";
import { listArchivedGarments } from "@/lib/domain/wardrobe/service";

export default async function ArchivedPiecesPage() {
  try {
    const garments = await listArchivedGarments();
    const summary =
      garments.length === 1
        ? "1 piece, kept with its photos and wear history."
        : `${garments.length} pieces, kept with their photos and wear history.`;

    return (
      <>
        <PageHeader
          title="archived pieces"
          summary={garments.length ? summary : undefined}
          back={{ href: "/wardrobe", label: "wardrobe" }}
        />
        <div className="pt-s20 md:pt-s32">
          <ArchivedPieces garments={garments} restoreAction={undoArchiveGarmentAction} />
        </div>
      </>
    );
  } catch (error) {
    if (error instanceof AuthenticationError) return <SignedOutState next="/wardrobe/archived" />;
    throw error;
  }
}
