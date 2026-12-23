"use client";

import { Plus } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { LoadResult } from "@/app/wardrobe/actions";
import { EmptyState, Field, PageHeader, PillButton, PillLink } from "@/components/garderobe";
import { AddPiecePanel } from "@/components/wardrobe/add-piece-panel";
import { GarmentCard } from "@/components/wardrobe/garment-card";
import type { WardrobeAction, WardrobeCollection } from "@/components/wardrobe/types";
import { useAddPiece } from "@/components/wardrobe/use-add-piece";
import type { LoadGarmentDetail } from "@/components/wardrobe/use-garment-detail";
import { useRecentlyDeleted } from "@/components/wardrobe/use-recently-deleted";
import { useWardrobeView } from "@/components/wardrobe/use-wardrobe-view";
import { WardrobeFilters } from "@/components/wardrobe/wardrobe-filters";
import { summariseAvailability } from "@/lib/domain/wardrobe/browse";
import type { GarmentListItem, GarmentSummary } from "@/lib/domain/wardrobe/service";
import { useIdlePreload } from "@/lib/ui/use-idle-preload";

const loadGarmentPanel = () => import("@/components/wardrobe/garment-panel");
const loadSelectMode = () => import("@/components/wardrobe/select-mode");
const loadDeletedSheet = () => import("@/components/garderobe/wardrobe/recently-deleted-sheet");
const loadCollectionSheet = () => import("@/components/garderobe/wardrobe/manage-collection-sheet");
const preloadPanels = () => Promise.all([loadGarmentPanel(), loadSelectMode(), loadDeletedSheet()]);

const GarmentPanel = dynamic(() => loadGarmentPanel().then((module) => module.GarmentPanel));
const SelectMode = dynamic(() => loadSelectMode().then((module) => module.SelectMode));
const RecentlyDeletedSheet = dynamic(() => loadDeletedSheet().then((module) => module.RecentlyDeletedSheet));
const ManageCollectionSheet = dynamic(() => loadCollectionSheet().then((module) => module.ManageCollectionSheet));

export type WardrobeShopProps = {
  garments: GarmentListItem[];
  collections: WardrobeCollection[];
  /** Whether the plan fills in a piece's details from its photo. */
  canUseFeatureLabels: boolean;
  createGarmentAction: WardrobeAction;
  createPhotoDraftAction: WardrobeAction;
  createProductUrlDraftAction: WardrobeAction;
  createReceiptDraftAction: WardrobeAction;
  addGarment3dAssetAction: WardrobeAction;
  addGarmentImageAction: WardrobeAction;
  setGarmentFeatureImageAction: WardrobeAction;
  deleteGarmentAction: WardrobeAction;
  archiveGarmentAction: WardrobeAction;
  restoreGarmentAction: WardrobeAction;
  bulkDeleteGarmentsAction: WardrobeAction;
  toggleGarmentFavouriteAction: WardrobeAction;
  logWearAction: WardrobeAction;
  updateGarmentAction: WardrobeAction;
  createCollectionAction: WardrobeAction;
  renameCollectionAction: WardrobeAction;
  deleteCollectionAction: WardrobeAction;
  loadGarmentDetailAction: LoadGarmentDetail;
  loadRecentlyDeletedAction: () => Promise<LoadResult<GarmentSummary[]>>;
};

/** The wardrobe: every piece in one grid, with the panels that open over it. */
export function WardrobeShop({ garments, collections, canUseFeatureLabels, ...actions }: WardrobeShopProps) {
  const router = useRouter();
  const view = useWardrobeView(garments, collections);
  const { openGarment, openGarmentId, openPiece, closePiece } = view;
  const [selectedIds, setSelectedIds] = useState<string[] | null>(null);
  const [managed, setManaged] = useState<WardrobeCollection | null>(null);
  const deleted = useRecentlyDeleted(actions.loadRecentlyDeletedAction, actions.restoreGarmentAction);
  const adding = useAddPiece({
    actions: {
      manual: actions.createGarmentAction,
      photo: actions.createPhotoDraftAction,
      productLink: actions.createProductUrlDraftAction,
      receipt: actions.createReceiptDraftAction
    },
    isOpen: view.isAdding,
    onClose: view.closeAdding,
    onAdded: openPiece
  });
  const summary = useMemo(() => summariseAvailability(garments), [garments]);

  useIdlePreload(preloadPanels);

  // A piece can leave the wardrobe while it is open, or be named by an old link.
  useEffect(() => {
    if (openGarmentId && !openGarment) closePiece();
  }, [openGarmentId, openGarment, closePiece]);

  const toggleSelected = (id: string) =>
    setSelectedIds((current) =>
      current?.includes(id) ? current.filter((selected) => selected !== id) : [...(current ?? []), id]
    );

  return (
    <>
      <PageHeader
        title="wardrobe"
        summary={summary}
        actions={
          <div className="flex w-[calc(100vw-40px)] items-end gap-s8 md:w-72">
            <Field
              label="search pieces"
              type="search"
              value={view.filters.query}
              onChange={(event) => view.setFilter("query", event.target.value)}
              placeholder={`Search ${garments.length} pieces`}
              className="min-w-0 flex-1"
            />
            {/* The sidebar has this button on a wide screen. */}
            <PillLink href="/wardrobe?create=1" size="compact" fullWidth={false} className="md:hidden">
              add
            </PillLink>
          </div>
        }
      />

      <div className="pt-s20 md:pt-s32">
        <WardrobeFilters
          view={view}
          garments={garments}
          collections={collections}
          onManageCollection={setManaged}
          onSelect={selectedIds ? undefined : () => setSelectedIds([])}
        />
      </div>

      {garments.length === 0 ? (
        <EmptyState
          title="your wardrobe is empty"
          description="Start with a few pieces you wear often. We read each photo, and you check it before it is added."
          action={
            <PillLink href="/wardrobe/batch/new" fullWidth={false}>
              choose photos
            </PillLink>
          }
        />
      ) : view.shown.length === 0 ? (
        <EmptyState
          title="nothing matches"
          description="No piece fits every filter that is on. Take one off, or start again with the whole wardrobe."
          action={
            <PillButton type="button" variant="secondary" fullWidth={false} onClick={view.resetFilters}>
              clear the filters
            </PillButton>
          }
        />
      ) : (
        <ul className="grid grid-cols-2 gap-x-s14 gap-y-s32 pt-s20 sm:grid-cols-3 md:gap-x-s20 md:pt-s32 lg:grid-cols-4 xl:grid-cols-6">
          {view.shown.map((garment, index) => {
            const id = garment.id as string;
            return (
              <li key={id} className="min-w-0">
                <GarmentCard
                  garment={garment}
                  // Two pieces make the first row on a phone.
                  priority={index < 2}
                  actions={{
                    deleteAction: actions.deleteGarmentAction,
                    archiveAction: actions.archiveGarmentAction,
                    favouriteAction: actions.toggleGarmentFavouriteAction
                  }}
                  selection={
                    selectedIds
                      ? { isSelected: selectedIds.includes(id), toggle: () => toggleSelected(id) }
                      : null
                  }
                />
              </li>
            );
          })}
          {selectedIds ? null : (
            <li className="min-w-0">
              <Link
                href="/wardrobe/batch/new"
                className="flex aspect-[.78] flex-col items-center justify-center gap-s8 rounded-tile border border-dashed border-line-control px-s14 text-center text-body text-slate hover:border-ink hover:text-ink"
              >
                <Plus size={22} strokeWidth={1.25} aria-hidden="true" />
                add from photos
              </Link>
            </li>
          )}
        </ul>
      )}

      <div className="mt-s46 flex flex-wrap items-center gap-s8 border-t border-line-section py-s20">
        <p className="mr-auto text-body text-slate">Pieces you put away or deleted are kept here.</p>
        <PillLink href="/wardrobe/archived" size="compact" variant="secondary" fullWidth={false}>
          archived pieces
        </PillLink>
        <PillButton
          type="button"
          size="compact"
          variant="secondary"
          fullWidth={false}
          pending={deleted.isLoading}
          onClick={deleted.open}
        >
          recently deleted
        </PillButton>
      </div>

      <AddPiecePanel
        open={view.isAdding}
        onClose={view.closeAdding}
        source={view.addSource}
        onSourceChange={view.setAddSource}
        adding={adding}
        canReadPhotos={canUseFeatureLabels}
      />

      {openGarment ? (
        <GarmentPanel
          key={openGarment.id}
          garment={openGarment}
          onClose={closePiece}
          loadDetail={actions.loadGarmentDetailAction}
          actions={{
            addImage: actions.addGarmentImageAction,
            setMainImage: actions.setGarmentFeatureImageAction,
            add3dFile: actions.addGarment3dAssetAction,
            remove: actions.deleteGarmentAction,
            archive: actions.archiveGarmentAction,
            toggleFavourite: actions.toggleGarmentFavouriteAction,
            logWear: actions.logWearAction,
            update: actions.updateGarmentAction
          }}
        />
      ) : null}

      {deleted.pieces ? (
        <RecentlyDeletedSheet open items={deleted.pieces} onClose={deleted.close} restoreAction={deleted.restore} />
      ) : null}

      {selectedIds ? (
        <SelectMode
          selectedIds={selectedIds}
          onExit={() => setSelectedIds(null)}
          deleteAction={actions.bulkDeleteGarmentsAction}
          createCollectionAction={actions.createCollectionAction}
        />
      ) : null}

      {managed ? (
        <ManageCollectionSheet
          open
          collection={managed}
          onClose={() => setManaged(null)}
          onDeleted={() => {
            if (view.filters.collection === managed.id) view.setFilter("collection", "all");
            setManaged(null);
            router.refresh();
          }}
          renameAction={actions.renameCollectionAction}
          deleteAction={actions.deleteCollectionAction}
          onRenamed={() => router.refresh()}
        />
      ) : null}
    </>
  );
}
