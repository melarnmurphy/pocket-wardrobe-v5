"use client";

import { pieceName } from "@/lib/domain/wardrobe/insights";
import { useDeferredValue, useMemo, useState } from "react";
import {
  Chip,
  CutoutTile,
  EmptyState,
  Field,
  PillButton,
  PillLink,
  RadioCard,
  RadioCardGroup,
  SegmentedChips,
  Select,
  SidePanel
} from "@/components/garderobe";
import type { LookbookListItem } from "@/lib/domain/lookbook/service";
import type { GeneratedOutfit } from "@/lib/domain/outfits";
import { outfitFromGarments, type WeeklyPlanDay } from "@/lib/domain/outfits/week-plan";
import {
  DEFAULT_PIECE_PICKER_FILTERS,
  distinctValues,
  filterPickerPieces
} from "@/lib/domain/wardrobe/piece-picker";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";

type AddLookPanelProps = {
  open: boolean;
  onClose: () => void;
  day: WeeklyPlanDay;
  wardrobeItems: GarmentListItem[];
  lookbookEntries: LookbookListItem[];
  onApplyLook: (outfit: GeneratedOutfit) => void;
};

/** Builds a day's look by hand, from single pieces or from the pieces in a lookbook entry. */
export function AddLookPanel({
  open,
  onClose,
  day,
  wardrobeItems,
  lookbookEntries,
  onApplyLook
}: AddLookPanelProps) {
  const [source, setSource] = useState<"wardrobe" | "lookbook">("wardrobe");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [entryId, setEntryId] = useState<string | null>(null);

  const garmentById = useMemo(
    () => new Map(wardrobeItems.map((item) => [item.id, item])),
    [wardrobeItems]
  );
  const chosenIds =
    source === "wardrobe"
      ? selectedIds
      : (lookbookEntries.find((entry) => entry.id === entryId)?.items ?? []).map(
          (item) => item.garment_id ?? ""
        );
  const chosen = chosenIds.flatMap((id) => garmentById.get(id) ?? []);

  function toggle(garmentId: string) {
    setSelectedIds((current) =>
      current.includes(garmentId)
        ? current.filter((id) => id !== garmentId)
        : [...current, garmentId]
    );
  }

  return (
    <SidePanel
      open={open}
      onClose={onClose}
      title={`choose ${day.label.toLowerCase()}'s look`}
      description="Pick the pieces yourself, or start from a look in your lookbook."
      footer={
        <PillButton
          type="button"
          disabled={!chosen.length}
          onClick={() => onApplyLook(outfitFromGarments(chosen))}
        >
          {chosen.length === 1 ? "use 1 piece" : `use ${chosen.length} pieces`}
        </PillButton>
      }
    >
      <SegmentedChips
        legend="where to choose from"
        hideLegend
        value={source}
        onChange={setSource}
        options={[
          { value: "wardrobe", label: "wardrobe" },
          { value: "lookbook", label: "lookbook" }
        ]}
      />
      <div className="pt-s20">
        {source === "wardrobe" ? (
          <PiecePicker pieces={wardrobeItems} selectedIds={selectedIds} onToggle={toggle} />
        ) : (
          <LookbookPicker entries={lookbookEntries} value={entryId} onChange={setEntryId} />
        )}
      </div>
    </SidePanel>
  );
}

function PiecePicker({
  pieces,
  selectedIds,
  onToggle
}: {
  pieces: GarmentListItem[];
  selectedIds: string[];
  onToggle: (garmentId: string) => void;
}) {
  const [filters, setFilters] = useState(DEFAULT_PIECE_PICKER_FILTERS);
  const deferredFilters = useDeferredValue(filters);
  const shown = useMemo(() => filterPickerPieces(pieces, deferredFilters), [pieces, deferredFilters]);
  const types = useMemo(() => distinctValues(pieces.map((piece) => piece.category)), [pieces]);
  const colours = useMemo(
    () => distinctValues(pieces.map((piece) => piece.primary_colour_family)),
    [pieces]
  );
  const change = (updates: Partial<typeof filters>) =>
    setFilters((current) => ({ ...current, ...updates }));

  if (!pieces.length) {
    return (
      <EmptyState
        as="h3"
        title="your wardrobe is empty"
        description="Add a few pieces first, and then you can plan with them."
        action={
          <PillLink href="/wardrobe?create=1" size="compact" variant="secondary" fullWidth={false}>
            add a piece
          </PillLink>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-s20">
      <Field
        label="search"
        type="search"
        value={filters.query}
        onChange={(event) => change({ query: event.target.value })}
        placeholder="Name, brand or material"
      />
      <div className="grid grid-cols-2 gap-s14">
        <Select
          label="type"
          value={filters.type}
          onChange={(event) => change({ type: event.target.value })}
          options={[
            { value: "all", label: "every type" },
            ...types.map((type) => ({ value: type, label: type }))
          ]}
        />
        <Select
          label="colour"
          value={filters.colour}
          onChange={(event) => change({ colour: event.target.value })}
          options={[
            { value: "all", label: "every colour" },
            ...colours.map((colour) => ({ value: colour, label: colour }))
          ]}
        />
      </div>
      <div>
        <Chip
          type="button"
          pressed={filters.favouritesOnly}
          onClick={() => change({ favouritesOnly: !filters.favouritesOnly })}
        >
          favourites only
        </Chip>
      </div>

      {shown.length ? (
        <ul className="grid grid-cols-3 gap-x-s14 gap-y-s20">
          {shown.map((piece) => {
            const id = piece.id as string;
            const name = pieceName(piece);
            const isSelected = selectedIds.includes(id);
            return (
              <li key={id}>
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => onToggle(id)}
                  className="block w-full rounded-tile text-left press"
                >
                  <CutoutTile
                    src={piece.preview_url}
                    alt=""
                    sizes="130px"
                    className={isSelected ? "outline-2 outline-oxblood" : ""}
                  />
                  <span className="block pt-s8 text-meta text-ink">{name}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-body text-slate">No pieces match. Clear a filter to see more.</p>
      )}
    </div>
  );
}

function LookbookPicker({
  entries,
  value,
  onChange
}: {
  entries: LookbookListItem[];
  value: string | null;
  onChange: (entryId: string) => void;
}) {
  if (!entries.length) {
    return (
      <EmptyState
        as="h3"
        title="your lookbook is empty"
        description="Save a look there and link it to pieces you own, and it will be ready to plan with."
        action={
          <PillLink href="/lookbook" size="compact" variant="secondary" fullWidth={false}>
            open the lookbook
          </PillLink>
        }
      />
    );
  }

  return (
    <RadioCardGroup legend="look" hideLegend>
      {entries.map((entry) => {
        const linked = entry.items.filter((item) => item.garment_id).length;
        return (
          <RadioCard
            key={entry.id}
            name="lookbook-entry"
            value={entry.id as string}
            label={entry.title ?? "untitled look"}
            description={
              linked
                ? `Uses ${linked} ${linked === 1 ? "piece" : "pieces"} you own.`
                : "Link a piece you own to this look before you plan with it."
            }
            disabled={!linked}
            checked={value === entry.id}
            onChange={onChange}
          />
        );
      })}
    </RadioCardGroup>
  );
}
