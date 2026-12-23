"use client";

import { Star } from "lucide-react";
import { useState } from "react";
import { FieldError, PillButton, PillLink, SidePanel, StatBlock, Tag, TextLink } from "@/components/garderobe";
import { DeletePieceDialog } from "@/components/wardrobe/delete-piece-dialog";
import { Garment3dFiles } from "@/components/wardrobe/garment-3d-files";
import { GarmentEditForm } from "@/components/wardrobe/garment-edit-form";
import { GarmentPhotos } from "@/components/wardrobe/garment-photos";
import { ImportSummarySection } from "@/components/wardrobe/import-summary-section";
import { LogWearForm } from "@/components/wardrobe/log-wear-form";
import { PanelSection } from "@/components/wardrobe/panel-section";
import { RecentWears } from "@/components/wardrobe/recent-wears";
import type { WardrobeAction } from "@/components/wardrobe/types";
import { useFavourite } from "@/components/wardrobe/use-favourite";
import { useGarmentDetail, type LoadGarmentDetail } from "@/components/wardrobe/use-garment-detail";
import { costPerWear } from "@/lib/domain/wardrobe/browse";
import { pieceName } from "@/lib/domain/wardrobe/insights";
import { unavailableReason } from "@/lib/domain/wardrobe/piece";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";
import { formatPrice } from "@/lib/ui/format-price";

export type GarmentPanelActions = {
  addImage: WardrobeAction;
  setMainImage: WardrobeAction;
  add3dFile: WardrobeAction;
  remove: WardrobeAction;
  archive: WardrobeAction;
  toggleFavourite: WardrobeAction;
  logWear: WardrobeAction;
  update: WardrobeAction;
};

/**
 * One piece, over the wardrobe. It opens with what the grid already holds. Everything that
 * loads later goes into space kept for it, or below what is already on screen.
 */
export function GarmentPanel({
  garment,
  onClose,
  loadDetail,
  actions
}: {
  garment: GarmentListItem;
  onClose: () => void;
  loadDetail: LoadGarmentDetail;
  actions: GarmentPanelActions;
}) {
  const [isDeleting, setIsDeleting] = useState(false);
  const { detail, error, retry } = useGarmentDetail(garment, loadDetail, onClose);
  const { isFavourite, toggle } = useFavourite(garment, actions.toggleFavourite);
  const perWear = costPerWear(garment);
  const unavailable = unavailableReason(garment);
  const facts = [garment.brand, garment.category, garment.subcategory, garment.material].filter(Boolean);

  return (
    <>
      <SidePanel
        open
        onClose={onClose}
        title={pieceName(garment)}
        description={facts.join(" · ")}
        footer={
          <>
            <PillLink href={`/wardrobe/${garment.id}`} size="compact" variant="secondary">
              open the piece
            </PillLink>
            <PillLink href={`/outfits?pieces=${garment.id}`} size="compact" variant="secondary">
              plan a look
            </PillLink>
          </>
        }
      >
        <GarmentPhotos
          garment={garment}
          images={detail?.images ?? null}
          addAction={actions.addImage}
          setMainAction={actions.setMainImage}
        >
          <StatBlock size="md" value={String(garment.wear_count)} label={garment.wear_count === 1 ? "wear" : "wears"} />
          {perWear !== null ? (
            <StatBlock size="sm" value={formatPrice(perWear, garment.purchase_currency)} label="each wear" />
          ) : null}
          <div className="flex flex-wrap gap-s4">
            {unavailable ? <Tag tone="strong">{unavailable}</Tag> : null}
            {[garment.primary_colour_family, ...garment.seasonality].filter(Boolean).map((fact) => (
              <Tag key={fact}>{fact}</Tag>
            ))}
          </div>
          <button
            type="button"
            aria-pressed={isFavourite}
            onClick={toggle}
            className={`-ml-s4 inline-flex h-11 items-center gap-s8 self-start rounded-control px-s4 text-body ${isFavourite ? "text-oxblood" : "text-slate hover:text-ink"}`}
          >
            <Star size={16} strokeWidth={1.5} aria-hidden="true" fill={isFavourite ? "currentColor" : "none"} />
            favourite
          </button>
        </GarmentPhotos>

        <PanelSection title="log a wear">
          <LogWearForm garmentId={garment.id as string} action={actions.logWear} />
        </PanelSection>

        <PanelSection title="details">
          <GarmentEditForm garment={garment} action={actions.update} />
        </PanelSection>

        <PanelSection title="recent wears">
          {error ? (
            <div className="flex flex-col items-start gap-s8">
              <FieldError>{error}</FieldError>
              <PillButton type="button" size="compact" variant="secondary" fullWidth={false} onClick={retry}>
                try again
              </PillButton>
            </div>
          ) : (
            <RecentWears wears={detail?.recent_wear_events ?? null} />
          )}
        </PanelSection>

        {detail ? (
          <>
            <ImportSummarySection metadata={detail.extraction_metadata_json} />
            <Garment3dFiles garmentId={garment.id as string} files={detail.three_d_assets} action={actions.add3dFile} />
            <div className="border-t border-line-section pt-s14">
              <TextLink type="button" className="h-11!" onClick={() => setIsDeleting(true)}>
                delete this piece
              </TextLink>
            </div>
          </>
        ) : null}
      </SidePanel>

      {isDeleting ? (
        <DeletePieceDialog
          garment={garment}
          onClose={() => setIsDeleting(false)}
          onGone={onClose}
          deleteAction={actions.remove}
          archiveAction={actions.archive}
        />
      ) : null}
    </>
  );
}
