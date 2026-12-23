"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FieldError } from "@/components/garderobe/field";
import { HairlineListRow } from "@/components/garderobe/hairline-list-row";
import { PillButton, TextLink } from "@/components/garderobe/pill-button";
import { DisposalSheet } from "@/components/garderobe/wardrobe/disposal-sheet";
import { PickerSheet } from "@/components/garderobe/wardrobe/picker-sheet";
import { RecutSheet } from "@/components/garderobe/wardrobe/recut-sheet";
import { SeasonalStorageDialog } from "@/components/garderobe/wardrobe/seasonal-storage-dialog";
import { WearCorrectionSheet } from "@/components/garderobe/wardrobe/wear-correction-sheet";
import { formatWearDate } from "@/components/wardrobe/recent-wears";
import type { WardrobeAction } from "@/components/wardrobe/types";
import { useWardrobeAction } from "@/components/wardrobe/use-wardrobe-action";

// The page of a piece is rendered on the server. Each control here is the small part of it
// that opens a sheet, so the rest of the page sends no code to the browser.

/** Opens the sheet that replaces the piece's photo. */
export function RecutControl({ garmentId, addImageAction }: { garmentId: string; addImageAction: WardrobeAction }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <TextLink type="button" className="h-11!" onClick={() => setOpen(true)}>
        replace the photo
      </TextLink>
      <RecutSheet
        open={open}
        garmentId={garmentId}
        onClose={() => setOpen(false)}
        addImageAction={addImageAction}
      />
    </>
  );
}

/** Asks what happened to the piece before it is archived, so that the reason is kept. */
export function DisposalControl({
  garmentId,
  pieceName,
  archiveAction,
  undoAction
}: {
  garmentId: string;
  pieceName: string;
  archiveAction: WardrobeAction;
  undoAction: (garmentId: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <PillButton type="button" size="compact" variant="secondary" onClick={() => setOpen(true)}>
        let it go
      </PillButton>
      <DisposalSheet
        open={open}
        garmentId={garmentId}
        onClose={() => setOpen(false)}
        archiveAction={archiveAction}
        pieceName={pieceName}
        undoAction={undoAction}
      />
    </>
  );
}

/** Puts a piece away for the season. Bringing it back needs no question, because nothing is lost. */
export function SeasonalStorageControl({
  garmentId,
  pieceName,
  stored,
  setSeasonalStorageAction
}: {
  garmentId: string;
  pieceName: string;
  stored: boolean;
  setSeasonalStorageAction: WardrobeAction;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const { run, isPending, error } = useWardrobeAction(setSeasonalStorageAction, (result) => {
    setOpen(false);
    if (result.status === "success") router.refresh();
  });

  return (
    <>
      {stored ? (
        <PillButton
          type="button"
          size="compact"
          variant="secondary"
          fullWidth={false}
          pending={isPending}
          onClick={() => run({ garment_id: garmentId, stored: "false" })}
        >
          bring it back
        </PillButton>
      ) : (
        <TextLink type="button" className="h-11!" onClick={() => setOpen(true)}>
          store for the season
        </TextLink>
      )}
      <SeasonalStorageDialog
        open={open}
        pieceName={pieceName}
        pending={isPending}
        onClose={() => setOpen(false)}
        onConfirm={() => run({ garment_id: garmentId, stored: "true" })}
      />
      {error ? <FieldError>{error}</FieldError> : null}
    </>
  );
}

type WearHistoryEvent = { id: string; worn_at: string; occasion?: string | null };

/** The recent wears of a piece, each of which can be corrected or removed. */
export function WearHistorySection({
  wearEvents,
  updateAction,
  deleteAction
}: {
  wearEvents: WearHistoryEvent[];
  updateAction: WardrobeAction;
  deleteAction: WardrobeAction;
}) {
  const [selected, setSelected] = useState<WearHistoryEvent | null>(null);
  const newestFirst = [...wearEvents].sort((a, b) => Date.parse(b.worn_at) - Date.parse(a.worn_at));

  return (
    <>
      <ul>
        {newestFirst.map((event, index) => (
          <li key={event.id}>
            <HairlineListRow
              last={index === newestFirst.length - 1}
              title={formatWearDate(event.worn_at)}
              meta={event.occasion}
              trailing={
                <TextLink
                  type="button"
                  className="h-11!"
                  aria-label={`correct the wear on ${formatWearDate(event.worn_at)}`}
                  onClick={() => setSelected(event)}
                >
                  correct
                </TextLink>
              }
            />
          </li>
        ))}
      </ul>
      {selected ? (
        <WearCorrectionSheet
          open
          wearEventId={selected.id}
          wornAt={selected.worn_at}
          occasion={selected.occasion ?? null}
          onClose={() => setSelected(null)}
          updateAction={updateAction}
          deleteAction={deleteAction}
        />
      ) : null}
    </>
  );
}

/**
 * Every field of a piece that its edit form sends. A save clears a field that arrives
 * empty and always replaces the seasons, so changing one field still sends them all.
 */
export type GarmentFieldSnapshot = {
  garment_id: string;
  title: string | null;
  brand: string | null;
  category: string;
  subcategory: string | null;
  material: string | null;
  size: string | null;
  fit: string | null;
  formality_level: string | null;
  purchase_currency: string | null;
  purchase_price: number | null;
  purchase_date: string | null;
  retailer: string | null;
  primary_colour_family: string | null;
  seasonality: string[];
};

/** One fact about a piece that opens a list of other values. */
export function FieldPickerControl({
  label,
  field,
  value,
  options,
  snapshot,
  updateAction
}: {
  label: string;
  field: "category" | "material" | "primary_colour_family";
  value: string | null;
  options: string[];
  snapshot: GarmentFieldSnapshot;
  updateAction: WardrobeAction;
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const { run, isPending, error } = useWardrobeAction(updateAction, (result) => {
    if (result.status === "success") router.refresh();
  });

  const choose = (next: string) => {
    const { seasonality, ...fields } = { ...snapshot, [field]: next };
    run({
      ...Object.fromEntries(Object.entries(fields).map(([name, current]) => [name, String(current ?? "")])),
      seasonality
    });
  };

  return (
    <div>
      <button
        type="button"
        aria-busy={isPending || undefined}
        onClick={() => setOpen(true)}
        className={`flex min-h-11 w-full items-center justify-between gap-s20 border-b border-line py-s14 text-left text-body text-slate hover:text-ink ${isPending ? "opacity-45" : ""}`}
      >
        <span>{label}</span>
        <span className="text-ink underline decoration-line-control underline-offset-4">{value ?? "add"}</span>
      </button>
      <PickerSheet
        open={open}
        title={label}
        options={options}
        value={value}
        onClose={() => setOpen(false)}
        onSelect={choose}
      />
      {error ? <FieldError>{error}</FieldError> : null}
    </div>
  );
}
