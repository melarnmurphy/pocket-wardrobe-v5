import { notFound } from "next/navigation";
import {
  addGarmentImageAction,
  addToLetGoAction,
  archiveGarmentAction,
  deleteWearEventAction,
  loadMergeTargetsAction,
  mergeGarmentsAction,
  removeFromLetGoAction,
  setAvailabilityAction,
  setPriceManuallyAction,
  setSeasonalStorageAction,
  undoArchiveGarmentAction,
  updateGarmentAction,
  updateWearEventAction
} from "@/app/wardrobe/actions";
import { AuthRequiredCard } from "@/components/auth-required-card";
import { BackLink, CutoutTile, PillLink, StatBlock } from "@/components/garderobe";
import { DetailPage, PageSection } from "@/components/garderobe/templates";
import {
  DisposalControl,
  FieldPickerControl,
  RecutControl,
  SeasonalStorageControl,
  WearHistorySection,
  type GarmentFieldSnapshot
} from "@/components/garderobe/wardrobe/piece-detail-panels";
import { PricePanel } from "@/components/garderobe/wardrobe/price-panel";
import { AvailabilityControl } from "@/components/wardrobe/availability-control";
import { LetGoControl } from "@/components/wardrobe/let-go-control";
import { formatWearDate } from "@/components/wardrobe/recent-wears";
import { RestorePieceButton } from "@/components/wardrobe/restore-piece-button";
import { AuthenticationError } from "@/lib/auth";
import { RECIPE_WARDROBE_CATEGORIES } from "@/lib/domain/trends/styling-recipe";
import { canonicalWardrobeColours } from "@/lib/domain/wardrobe/colours";
import { pieceName } from "@/lib/domain/wardrobe/insights";
import { isCentredCategory } from "@/lib/domain/wardrobe/piece";
import { getGarmentById, type GarmentDetail } from "@/lib/domain/wardrobe/service";
import { formatPrice } from "@/lib/ui/format-price";
import { MergePicker } from "./merge-picker";

const MATERIAL_OPTIONS = [
  "cotton",
  "linen",
  "wool",
  "silk",
  "leather",
  "denim",
  "cashmere",
  "polyester",
  "synthetic blend"
];

const PRICE_SOURCE_LABEL: Record<string, string> = {
  store: "from the shop",
  receipt: "from a receipt",
  manual: "typed by hand"
};

export default async function PieceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const garment = await getGarmentById(id);
    if (!garment) notFound();

    return garment.archived_at ? <ArchivedPiece garment={garment} /> : <OwnedPiece garment={garment} />;
  } catch (error) {
    if (error instanceof AuthenticationError) {
      return (
        <AuthRequiredCard
          next="/wardrobe"
          title="sign in to see this piece"
          description="Your wardrobe is private to you."
        />
      );
    }
    throw error;
  }
}

function OwnedPiece({ garment }: { garment: GarmentDetail }) {
  const id = garment.id as string;
  const name = pieceName(garment);
  const snapshot = toFieldSnapshot(garment);
  const isStored = Boolean(garment.seasonally_stored_at);

  return (
    <DetailPage
      back={<BackLink href="/wardrobe" label="wardrobe" />}
      media={
        <>
          <PiecePhoto garment={garment} />
          <RecutControl garmentId={id} addImageAction={addGarmentImageAction} />
        </>
      }
      summary={
        <>
          <PieceHeading garment={garment} />
          <PieceStats garment={garment} />
          <div className="border-t border-line-section">
            <FieldPickerControl
              label="category"
              field="category"
              value={garment.category}
              options={[...RECIPE_WARDROBE_CATEGORIES]}
              snapshot={snapshot}
              updateAction={updateGarmentAction}
            />
            <FieldPickerControl
              label="colour"
              field="primary_colour_family"
              value={garment.primary_colour_family ?? null}
              options={canonicalWardrobeColours.map((colour) => colour.family)}
              snapshot={snapshot}
              updateAction={updateGarmentAction}
            />
            <FieldPickerControl
              label="fabric"
              field="material"
              value={garment.material ?? null}
              options={MATERIAL_OPTIONS}
              snapshot={snapshot}
              updateAction={updateGarmentAction}
            />
          </div>
        </>
      }
      actions={
        <>
          <PillLink href={`/local/list/${id}`} size="compact">
            sell this locally
          </PillLink>
          <DisposalControl
            garmentId={id}
            pieceName={name}
            archiveAction={archiveGarmentAction}
            undoAction={undoArchiveGarmentAction}
          />
        </>
      }
    >
      <PageSection title="where it is">
        <AvailabilityControl
          garmentId={id}
          availability={garment.availability}
          action={setAvailabilityAction}
        />
        <div className="flex flex-wrap items-center gap-x-s20 pt-s14">
          {isStored ? (
            <p className="text-body text-slate">It is stored for the season, and still counts in your wardrobe.</p>
          ) : null}
          <SeasonalStorageControl
            garmentId={id}
            pieceName={name}
            stored={isStored}
            setSeasonalStorageAction={setSeasonalStorageAction}
          />
        </div>
      </PageSection>

      <div className="grid md:grid-cols-2 md:gap-x-s46">
        <PageSection title="price">
          <PricePanel
            garmentId={id}
            currentPrice={garment.purchase_price ?? null}
            currentCurrency={garment.purchase_currency ?? null}
            source={garment.price_source ? (PRICE_SOURCE_LABEL[garment.price_source] ?? garment.price_source) : null}
            setPriceAction={setPriceManuallyAction}
          />
        </PageSection>
        <PageSection title="recent wears">
          {garment.recent_wear_events.length ? (
            <WearHistorySection
              wearEvents={garment.recent_wear_events}
              updateAction={updateWearEventAction}
              deleteAction={deleteWearEventAction}
            />
          ) : (
            <p className="text-body text-slate">No wears are logged yet. The first one starts the cost per wear.</p>
          )}
        </PageSection>
      </div>

      <PageSection title="thinking of letting it go?">
        <LetGoControl
          garmentId={id}
          reason={garment.let_go_reason ?? null}
          addAction={addToLetGoAction}
          removeAction={removeFromLetGoAction}
        />
      </PageSection>

      <PageSection title="added twice?">
        <MergePicker
          sourceGarmentId={id}
          sourceTitle={name}
          loadTargetsAction={loadMergeTargetsAction}
          mergeAction={mergeGarmentsAction}
        />
      </PageSection>
    </DetailPage>
  );
}

function ArchivedPiece({ garment }: { garment: GarmentDetail }) {
  const date = formatWearDate(garment.archived_at as string);

  return (
    <DetailPage
      back={<BackLink href="/wardrobe/archived" label="archived pieces" />}
      media={<PiecePhoto garment={garment} />}
      summary={
        <>
          <PieceHeading garment={garment} />
          <p className="text-body text-slate">
            {garment.archive_reason
              ? `It left your wardrobe on ${date}, marked as ${garment.archive_reason}.`
              : `It left your wardrobe on ${date}.`}{" "}
            Its wear history is kept.
          </p>
          <PieceStats garment={garment} />
        </>
      }
      actions={
        <RestorePieceButton
          garmentId={garment.id as string}
          name={pieceName(garment)}
          restoreAction={undoArchiveGarmentAction}
        />
      }
    />
  );
}

function PiecePhoto({ garment }: { garment: GarmentDetail }) {
  return (
    <CutoutTile
      src={garment.preview_url}
      alt={pieceName(garment)}
      centre={isCentredCategory(garment.category)}
      priority
      sizes="(min-width: 768px) 55vw, 90vw"
      className="max-h-[52svh] w-full md:max-h-[70vh]"
    />
  );
}

function PieceHeading({ garment }: { garment: GarmentDetail }) {
  const facts = [garment.brand, garment.subcategory, garment.size ? `size ${garment.size}` : null].filter(Boolean);
  return (
    <div>
      <h1 className="text-title text-balance text-ink md:text-display">{pieceName(garment)}</h1>
      {facts.length ? <p className="pt-s8 text-body text-slate">{facts.join(" · ")}</p> : null}
    </div>
  );
}

function PieceStats({ garment }: { garment: GarmentDetail }) {
  return (
    <div className="flex flex-wrap gap-x-s46 gap-y-s20">
      <StatBlock
        value={String(garment.wear_count)}
        label={garment.wear_count === 1 ? "wear" : "wears"}
        note={garment.last_worn_at ? `last on ${formatWearDate(garment.last_worn_at)}` : undefined}
      />
      {garment.cost_per_wear !== null && garment.cost_per_wear !== undefined ? (
        <StatBlock value={formatPrice(garment.cost_per_wear, garment.purchase_currency)} label="each wear" />
      ) : null}
    </div>
  );
}

function toFieldSnapshot(garment: GarmentDetail): GarmentFieldSnapshot {
  return {
    garment_id: garment.id as string,
    title: garment.title ?? null,
    brand: garment.brand ?? null,
    category: garment.category,
    subcategory: garment.subcategory ?? null,
    material: garment.material ?? null,
    size: garment.size ?? null,
    fit: garment.fit ?? null,
    formality_level: garment.formality_level ?? null,
    purchase_currency: garment.purchase_currency ?? null,
    purchase_price: garment.purchase_price ?? null,
    purchase_date: garment.purchase_date ?? null,
    retailer: garment.retailer ?? null,
    primary_colour_family: garment.primary_colour_family ?? null,
    seasonality: garment.seasonality ?? []
  };
}
