import { redirect } from "next/navigation";
import type { Route } from "next";
import { AuthenticationError } from "@/lib/auth";
import { getUserEntitlements } from "@/lib/domain/entitlements/service";
import {
  listCollections,
  listWardrobeGarments
} from "@/lib/domain/wardrobe/service";
import { listUnfinishedPhotoBatches } from "@/lib/domain/ingestion/batch";
import { PillLink, SignedOutState } from "@/components/garderobe";
import { WardrobeShop } from "@/components/wardrobe-shop";
import {
  addGarment3dAssetAction,
  addGarmentImageAction,
  archiveGarmentAction,
  bulkDeleteGarmentsAction,
  createCollectionAction,
  createGarmentAction,
  createPhotoDraftAction,
  createProductUrlDraftAction,
  createReceiptDraftAction,
  deleteCollectionAction,
  deleteGarmentAction,
  loadGarmentDetailAction,
  loadRecentlyDeletedAction,
  logWearAction,
  renameCollectionAction,
  restoreGarmentAction,
  setGarmentFeatureImageAction,
  updateGarmentAction,
  toggleGarmentFavouriteAction
} from "@/app/wardrobe/actions";

export default async function WardrobeItemsPage({
  searchParams
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  try {
    const resolvedSearchParams = searchParams ? await searchParams : undefined;
    const view = firstParam(resolvedSearchParams?.view);
    if (view === "outfits") redirect("/wardrobe/outfits" as Route);
    if (view === "avatar") redirect("/wardrobe/avatar" as Route);

    const [
      garments,
      entitlements,
      unfinishedBatches,
      collections
    ] = await Promise.all([
      listWardrobeGarments(),
      getUserEntitlements(),
      listUnfinishedPhotoBatches(),
      listCollections()
    ]);
    const runningBatches = unfinishedBatches.filter((batch) => batch.status === "running");

    return (
      <>
        {runningBatches.map((batch) => (
          <div
            key={batch.id}
            className="mb-s20 flex flex-wrap items-center justify-between gap-s14 border-y border-line-section py-s14"
          >
            <p className="text-body text-ink">
              We have read {batch.done_count} of the {batch.total_count} photos you added.
            </p>
            <PillLink href={`/wardrobe/batch/${batch.id}`} size="compact" variant="neutral" fullWidth={false}>
              check them
            </PillLink>
          </div>
        ))}
        <WardrobeShop
          garments={garments}
          canUseFeatureLabels={entitlements.feature_labels_enabled}
          createGarmentAction={createGarmentAction}
          createPhotoDraftAction={createPhotoDraftAction}
          createProductUrlDraftAction={createProductUrlDraftAction}
          createReceiptDraftAction={createReceiptDraftAction}
          addGarment3dAssetAction={addGarment3dAssetAction}
          addGarmentImageAction={addGarmentImageAction}
          deleteGarmentAction={deleteGarmentAction}
          setGarmentFeatureImageAction={setGarmentFeatureImageAction}
          toggleGarmentFavouriteAction={toggleGarmentFavouriteAction}
          logWearAction={logWearAction}
          updateGarmentAction={updateGarmentAction}
          loadGarmentDetailAction={loadGarmentDetailAction}
          loadRecentlyDeletedAction={loadRecentlyDeletedAction}
          collections={collections}
          restoreGarmentAction={restoreGarmentAction}
          bulkDeleteGarmentsAction={bulkDeleteGarmentsAction}
          createCollectionAction={createCollectionAction}
          renameCollectionAction={renameCollectionAction}
          deleteCollectionAction={deleteCollectionAction}
          archiveGarmentAction={archiveGarmentAction}
        />
      </>
    );
  } catch (error) {
    if (error instanceof AuthenticationError) {
      return <SignedOutState next="/wardrobe" />;
    }

    throw error;
  }
}

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}
