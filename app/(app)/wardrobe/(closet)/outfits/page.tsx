import { AuthenticationError } from "@/lib/auth";
import { listSavedOutfits } from "@/lib/domain/outfits/service";
import { PageHeader, PillLink, SignedOutState } from "@/components/garderobe";
import { SavedLooks } from "@/components/outfits/saved-looks";

export default async function ClosetOutfitsPage() {
  try {
    const savedOutfits = await listSavedOutfits();
    return (
      <>
        <PageHeader
          title="saved looks"
          summary={`${savedOutfits.length} ${savedOutfits.length === 1 ? "look" : "looks"}`}
          actions={
            savedOutfits.length ? (
              <PillLink href="/outfits" size="compact" fullWidth={false}>
                plan the week
              </PillLink>
            ) : undefined
          }
        />
        <div className="pt-s32">
          <SavedLooks outfits={savedOutfits} />
        </div>
      </>
    );
  } catch (error) {
    if (error instanceof AuthenticationError) {
      return <SignedOutState next="/wardrobe/outfits" />;
    }
    throw error;
  }
}
