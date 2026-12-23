"use client";

import { useMemo, useRef, useState, useTransition, type PointerEvent } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  CutoutTile,
  Field,
  HairlineListRow,
  PillButton,
  SegmentedChips,
  Select,
  TextLink
} from "@/components/garderobe";
import { PageSection } from "@/components/garderobe/templates";
import type { AvatarMeasurementSet } from "@/lib/domain/avatar/service";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";
import {
  defaultAvatarTilePositions,
  normalizeAvatarLayout,
  type AvatarLayout,
  type AvatarTilePosition
} from "@/lib/domain/avatar";
import { MAX_FORM_FILE_BYTES, preparePhoto } from "@/lib/ui/photo";
import type { AvatarActionResult } from "@/app/wardrobe/avatar-actions";
import type { AvatarMeasurementActionResult } from "@/app/wardrobe/avatar-actions";

type AvatarSlot = "accessory" | "top" | "pants" | "shoes";

type DragState = {
  pointerId: number;
  startX: number;
  lastX: number;
};

const ITEMS_LISTED = 8;
const MAX_REFERENCES = 5;

const slotOrder: AvatarSlot[] = ["accessory", "top", "pants", "shoes"];

const slotLabels: Record<AvatarSlot, string> = {
  accessory: "accessories",
  top: "tops",
  pants: "bottoms",
  shoes: "shoes"
};

const slotDescriptions: Record<AvatarSlot, string> = {
  accessory: "Bags, jewellery, belts, hats and finishing pieces.",
  top: "Shirts, knitwear, tees, blouses and jackets.",
  pants: "Trousers, denim, skirts, shorts and dresses.",
  shoes: "Shoes, boots, sneakers, heels and sandals."
};

export function AvatarStyler({
  garments,
  initialAvatarUrl,
  initialLayout,
  initialMeasurementSet,
  uploadAvatarPhotoAction,
  generateAvatarPhotoAction,
  saveAvatarLayoutAction,
  saveAvatarMeasurementsAction
}: {
  garments: GarmentListItem[];
  initialAvatarUrl: string | null;
  initialLayout: AvatarLayout | null;
  initialMeasurementSet: AvatarMeasurementSet | null;
  uploadAvatarPhotoAction: (formData: FormData) => Promise<AvatarActionResult>;
  generateAvatarPhotoAction: (formData: FormData) => Promise<AvatarActionResult>;
  saveAvatarLayoutAction: (formData: FormData) => Promise<AvatarActionResult>;
  saveAvatarMeasurementsAction: (formData: FormData) => Promise<AvatarMeasurementActionResult>;
}) {
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialAvatarUrl);
  const [layout, setLayout] = useState<AvatarLayout>(() => normalizeAvatarLayout(initialLayout));
  const [measurementSet, setMeasurementSet] = useState<AvatarMeasurementSet | null>(
    initialMeasurementSet
  );
  const [activeSlot, setActiveSlot] = useState<AvatarSlot>("top");
  const [selectedIndexes, setSelectedIndexes] = useState<Record<AvatarSlot, number>>({
    accessory: 0,
    top: 0,
    pants: 0,
    shoes: 0
  });
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const referenceInputRef = useRef<HTMLInputElement | null>(null);

  const garmentsBySlot = useMemo(() => groupGarmentsBySlot(garments), [garments]);
  const activeItems = garmentsBySlot[activeSlot];
  const hasAvatar = Boolean(avatarUrl);
  const selectedLook = useMemo(
    () =>
      Object.fromEntries(
        slotOrder.map((slot) => {
          const items = garmentsBySlot[slot];
          return [slot, items[selectedIndexes[slot] % Math.max(items.length, 1)] ?? null];
        })
      ) as Record<AvatarSlot, GarmentListItem | null>,
    [garmentsBySlot, selectedIndexes]
  );

  function updateSelectedIndex(slot: AvatarSlot, direction: 1 | -1) {
    const itemCount = garmentsBySlot[slot].length;

    if (!itemCount) {
      return;
    }

    setSelectedIndexes((current) => ({
      ...current,
      [slot]: (current[slot] + direction + itemCount) % itemCount
    }));
  }

  function handleAvatarUpload(file: File | null) {
    if (!file) {
      return;
    }

    setMessage("Saving your photo.");

    startTransition(async () => {
      const prepared = await preparePhoto(file, "avatar");
      if (prepared.status === "failed") {
        setMessage(prepared.message);
        return;
      }
      const formData = new FormData();
      formData.set("avatar", prepared.file);
      const result = await uploadAvatarPhotoAction(formData);

      if (result.status === "success") {
        setAvatarUrl(result.avatarUrl);
        setLayout(normalizeAvatarLayout(result.layout));
      }

      setMessage(result.message);
    });
  }

  function handleReferenceUpload(files: FileList | null) {
    const selectedFiles = Array.from(files ?? []).filter((file) => file.size > 0);

    if (!selectedFiles.length) {
      return;
    }

    if (selectedFiles.length > MAX_REFERENCES) {
      setMessage(`Choose up to ${MAX_REFERENCES} photos.`);
      return;
    }

    setMessage("Making your avatar. This can take a minute.");

    startTransition(async () => {
      const formData = new FormData();
      // One form carries every photo, so they share its room.
      const room = Math.floor(MAX_FORM_FILE_BYTES / selectedFiles.length);
      for (const file of selectedFiles) {
        const prepared = await preparePhoto(file, "avatar", room);
        if (prepared.status === "failed") {
          setMessage(prepared.message);
          return;
        }
        formData.append("references", prepared.file);
      }
      const result = await generateAvatarPhotoAction(formData);

      if (result.status === "success") {
        setAvatarUrl(result.avatarUrl);
        setLayout(normalizeAvatarLayout(result.layout));
      }

      setMessage(result.message);
    });
  }

  function saveLayout() {
    const formData = new FormData();
    formData.set("layout_json", JSON.stringify(layout));
    setMessage("Saving the placement.");

    startTransition(async () => {
      const result = await saveAvatarLayoutAction(formData);

      if (result.status === "success") {
        setAvatarUrl(result.avatarUrl);
        setLayout(normalizeAvatarLayout(result.layout));
      }

      setMessage(result.message);
    });
  }

  function saveMeasurements(formData: FormData) {
    setMessage("Saving your measurements.");

    startTransition(async () => {
      const result = await saveAvatarMeasurementsAction(formData);

      if (result.status === "success") {
        setMeasurementSet(result.measurement);
      }

      setMessage(result.message);
    });
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!hasAvatar) {
      return;
    }

    setDragState({
      pointerId: event.pointerId,
      startX: event.clientX,
      lastX: event.clientX
    });
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!dragState || dragState.pointerId !== event.pointerId) {
      return;
    }

    setDragState({ ...dragState, lastX: event.clientX });
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    if (!dragState || dragState.pointerId !== event.pointerId) {
      return;
    }

    const deltaX = event.clientX - dragState.startX;

    if (Math.abs(deltaX) > 42) {
      updateSelectedIndex(activeSlot, deltaX < 0 ? 1 : -1);
    }

    setDragState(null);
  }

  const activeGarment = selectedLook[activeSlot];
  const activePosition = getGarmentPosition(layout, activeSlot, activeGarment);

  function updateActivePosition(updates: Partial<AvatarTilePosition>) {
    if (!activeGarment?.id) {
      return;
    }

    setLayout((currentLayout) =>
      setGarmentPosition(currentLayout, activeSlot, activeGarment.id as string, {
        ...getGarmentPosition(currentLayout, activeSlot, activeGarment),
        ...updates
      })
    );
  }

  const swipableCount = slotOrder.reduce((total, slot) => total + garmentsBySlot[slot].length, 0);
  const slotOptions = slotOrder.map((slot) => ({
    value: slot,
    label: `${slotLabels[slot]} ${garmentsBySlot[slot].length}`
  }));

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-s14 pb-s20">
        <div>
          <h1 className="text-title text-ink">try pieces on your photo</h1>
          <p className="pt-s4 text-body text-slate">
            {swipableCount} of your {garments.length} pieces can go on.
          </p>
        </div>
        {hasAvatar ? (
          <PillButton
            type="button"
            size="compact"
            variant="secondary"
            fullWidth={false}
            disabled={isPending}
            onClick={() => fileInputRef.current?.click()}
          >
            change the photo
          </PillButton>
        ) : null}
      </div>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        aria-label="choose your photo"
        tabIndex={-1}
        className="sr-only"
        disabled={isPending}
        onChange={(event) => {
          handleAvatarUpload(event.target.files?.[0] ?? null);
          event.target.value = "";
        }}
      />
      <input
        ref={referenceInputRef}
        type="file"
        accept="image/*"
        multiple
        aria-label="choose two to five reference photos"
        tabIndex={-1}
        className="sr-only"
        disabled={isPending}
        onChange={(event) => {
          handleReferenceUpload(event.target.files);
          event.target.value = "";
        }}
      />

      <div className="grid gap-s32 lg:grid-cols-12 lg:gap-s46">
        <div className="min-w-0 self-start lg:sticky lg:top-s32 lg:col-span-7">
          <div
            className="relative flex min-h-[36rem] touch-pan-y select-none items-center justify-center overflow-hidden rounded-tile bg-paper"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={() => setDragState(null)}
          >
            {avatarUrl ? (
              <>
                <Image
                  src={avatarUrl}
                  alt="the photo you are styling"
                  width={900}
                  height={1200}
                  unoptimized
                  draggable={false}
                  className="absolute inset-0 size-full object-contain"
                />
                <div className="pointer-events-none absolute inset-0">
                  {slotOrder.map((slot) => (
                    <SelectedGarmentTile
                      key={slot}
                      garment={selectedLook[slot]}
                      position={getGarmentPosition(layout, slot, selectedLook[slot])}
                    />
                  ))}
                </div>
              </>
            ) : (
              <div className="max-w-md px-s20 py-s32 text-center">
                <h2 className="text-section text-balance text-ink">add a photo of yourself to start</h2>
                <p className="pt-s8 text-body text-slate">
                  A clear, front-facing photo from head to feet works best, with good light and a plain background. It
                  is stored privately.
                </p>
                <div className="flex flex-wrap justify-center gap-s8 pt-s20">
                  <PillButton
                    type="button"
                    fullWidth={false}
                    disabled={isPending}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    choose a photo
                  </PillButton>
                </div>
              </div>
            )}
          </div>

          {hasAvatar ? (
            <div className="flex items-center justify-between gap-s14 pt-s14">
              <StepButton
                label={`previous in ${slotLabels[activeSlot]}`}
                disabled={!activeItems.length}
                onClick={() => updateSelectedIndex(activeSlot, -1)}
              >
                <ChevronLeft size={16} strokeWidth={1.5} aria-hidden="true" />
              </StepButton>
              <p aria-live="polite" className="min-w-0 truncate text-center text-item text-ink">
                {activeGarment ? displayGarmentName(activeGarment) : `nothing in ${slotLabels[activeSlot]} yet`}
              </p>
              <StepButton
                label={`next in ${slotLabels[activeSlot]}`}
                disabled={!activeItems.length}
                onClick={() => updateSelectedIndex(activeSlot, 1)}
              >
                <ChevronRight size={16} strokeWidth={1.5} aria-hidden="true" />
              </StepButton>
            </div>
          ) : null}
        </div>

        <div className="min-w-0 lg:col-span-5">
          <p role="status" className={message ? "pb-s20 text-body text-slate" : "sr-only"}>
            {message}
          </p>

          {hasAvatar ? (
            <>
              <PageSection
                title="what to swap"
                action={
                  <TextLink
                    type="button"
                    onClick={() => setSelectedIndexes({ accessory: 0, top: 0, pants: 0, shoes: 0 })}
                  >
                    start again
                  </TextLink>
                }
              >
                <SegmentedChips
                  legend="swipe the photo to change"
                  options={slotOptions}
                  value={activeSlot}
                  onChange={setActiveSlot}
                />
                <p className="pt-s14 text-meta text-ink-meta">{slotDescriptions[activeSlot]}</p>
                {activeItems.length ? (
                  <ul className="pt-s8">
                    {activeItems.slice(0, ITEMS_LISTED).map((garment, index, listed) => {
                      const isSelected = selectedIndexes[activeSlot] % activeItems.length === index;
                      return (
                        <li key={garment.id}>
                          <button
                            type="button"
                            aria-pressed={isSelected}
                            onClick={() => setSelectedIndexes((current) => ({ ...current, [activeSlot]: index }))}
                            className="group/row w-full text-left"
                          >
                            <HairlineListRow
                              last={index === listed.length - 1}
                              leading={
                                <span className="block w-10">
                                  <CutoutTile src={garment.preview_url ?? null} alt="" sizes="40px" />
                                </span>
                              }
                              title={displayGarmentName(garment)}
                              meta={[garment.brand, garment.category].filter(Boolean).join(" · ")}
                              trailing={isSelected ? <span className="text-body text-oxblood">on now</span> : undefined}
                            />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="pt-s14 text-body text-slate">
                    Add a piece like this to your wardrobe, and you can swipe through it here.
                  </p>
                )}
              </PageSection>

              <PageSection title="where it sits">
                <div className="flex flex-col gap-s14">
                  <PlacementSlider
                    label="across"
                    value={activePosition.x}
                    min={0}
                    max={100}
                    disabled={!activeGarment}
                    onChange={(x) => updateActivePosition({ x })}
                  />
                  <PlacementSlider
                    label="down"
                    value={activePosition.y}
                    min={0}
                    max={100}
                    disabled={!activeGarment}
                    onChange={(y) => updateActivePosition({ y })}
                  />
                  <PlacementSlider
                    label="size"
                    value={activePosition.scale}
                    min={0.5}
                    max={1.8}
                    step={0.05}
                    disabled={!activeGarment}
                    onChange={(scale) => updateActivePosition({ scale })}
                  />
                  <div>
                    <PillButton type="button" size="compact" fullWidth={false} disabled={isPending} onClick={saveLayout}>
                      save the placement
                    </PillButton>
                  </div>
                </div>
              </PageSection>
            </>
          ) : null}

          <PageSection title="make an avatar instead">
            <p className="pb-s14 text-body text-slate">
              Choose two to five photos of yourself, or of someone who has agreed to it. We make one front-facing figure
              in a simple black outfit.
            </p>
            <PillButton
              type="button"
              size="compact"
              variant="secondary"
              fullWidth={false}
              disabled={isPending}
              onClick={() => referenceInputRef.current?.click()}
            >
              choose the photos
            </PillButton>
          </PageSection>

          <AvatarMeasurementsPanel measurementSet={measurementSet} action={saveMeasurements} disabled={isPending} />
        </div>
      </div>
    </section>
  );
}

function StepButton({
  label,
  disabled,
  onClick,
  children
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="press flex size-11 shrink-0 items-center justify-center rounded-pill border border-line-control text-ink hover:border-ink disabled:opacity-45"
    >
      {children}
    </button>
  );
}

const MEASUREMENTS = [
  { name: "height", label: "height" },
  { name: "shoulder_width", label: "shoulders" },
  { name: "chest", label: "chest" },
  { name: "bust", label: "bust" },
  { name: "waist", label: "waist" },
  { name: "hip", label: "hips" },
  { name: "inseam", label: "inseam" },
  { name: "arm_length", label: "arm" }
];

function AvatarMeasurementsPanel({
  measurementSet,
  action,
  disabled
}: {
  measurementSet: AvatarMeasurementSet | null;
  action: (formData: FormData) => void;
  disabled: boolean;
}) {
  const [system, setSystem] = useState<string>(measurementSet?.measurement_system ?? "metric");
  const unit = system === "imperial" ? "inches" : "cm";

  return (
    <PageSection title="your measurements">
      <form action={action} className="flex flex-col gap-s20">
        <p className="text-body text-slate">These are private, and they are kept for suggestions about fit.</p>
        <Select
          label="units"
          name="measurement_system"
          value={system}
          onChange={(event) => setSystem(event.target.value)}
          options={[
            { value: "metric", label: "centimetres" },
            { value: "imperial", label: "inches" }
          ]}
        />
        <div className="grid grid-cols-2 gap-s14">
          {MEASUREMENTS.map(({ name, label }) => (
            <Field
              key={name}
              label={`${label}, ${unit}`}
              name={name}
              type="number"
              inputMode="decimal"
              min="0"
              step="0.1"
              defaultValue={getMeasurementValue(measurementSet, name) ?? ""}
            />
          ))}
        </div>
        <div className="grid grid-cols-2 gap-s14">
          <Field
            label="skin tone"
            name="skin_tone_hex"
            optional
            hint="A colour code of # and six characters."
            defaultValue={getSkinToneHex(measurementSet)}
          />
          <Select
            label="undertone"
            name="skin_undertone"
            defaultValue={getSkinToneUndertone(measurementSet)}
            options={[
              { value: "", label: "not sure" },
              { value: "warm", label: "warm" },
              { value: "cool", label: "cool" },
              { value: "neutral", label: "neutral" }
            ]}
          />
        </div>
        <Field label="your shape" name="silhouette" optional defaultValue={getShapeString(measurementSet, "silhouette")} />
        <Field
          label="what matters in a fit"
          name="fit_priorities"
          optional
          hint="Separate each one with a comma."
          defaultValue={getShapeStringArray(measurementSet, "fit_priorities").join(", ")}
        />
        <div>
          <PillButton type="submit" size="compact" variant="secondary" fullWidth={false} disabled={disabled}>
            save measurements
          </PillButton>
        </div>
      </form>
    </PageSection>
  );
}

function groupGarmentsBySlot(garments: GarmentListItem[]) {
  const grouped: Record<AvatarSlot, GarmentListItem[]> = {
    accessory: [],
    top: [],
    pants: [],
    shoes: []
  };

  for (const garment of garments) {
    const slot = inferAvatarSlot(garment);

    if (slot) {
      grouped[slot].push(garment);
    }
  }

  return grouped;
}

function inferAvatarSlot(garment: GarmentListItem): AvatarSlot | null {
  const text = [garment.category, garment.subcategory, garment.title]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (/\b(shoe|shoes|sneaker|sneakers|boot|boots|heel|heels|sandal|sandals|loafer|loafers)\b/.test(text)) {
    return "shoes";
  }

  if (/\b(pant|pants|jean|jeans|trouser|trousers|skirt|short|shorts|bottom|bottoms|denim|dress)\b/.test(text)) {
    return "pants";
  }

  if (/\b(bag|bags|belt|belts|jewellery|jewelry|necklace|bracelet|earring|earrings|hat|scarf|sunglasses|accessory|accessories)\b/.test(text)) {
    return "accessory";
  }

  if (/\b(top|tops|shirt|shirts|tee|t-shirt|tank|blouse|knit|knitwear|sweater|cardigan|jacket|blazer|coat|outerwear|hoodie|bodysuit|vest)\b/.test(text)) {
    return "top";
  }

  return null;
}

function displayGarmentName(garment: GarmentListItem | null) {
  if (!garment) {
    return "";
  }

  return garment.title || garment.subcategory || garment.category || "untitled piece";
}

function getMeasurementValue(measurementSet: AvatarMeasurementSet | null, key: string) {
  const entry = getRecordValue(measurementSet?.body_measurements_json, key);
  const value = getRecordValue(entry, "value");
  return typeof value === "number" ? value : null;
}

function getSkinToneHex(measurementSet: AvatarMeasurementSet | null) {
  const value = getRecordValue(measurementSet?.skin_tone_json, "hex");
  return typeof value === "string" ? value : "";
}

function getSkinToneUndertone(measurementSet: AvatarMeasurementSet | null) {
  const value = getRecordValue(measurementSet?.skin_tone_json, "undertone");
  return typeof value === "string" ? value : "";
}

function getShapeString(measurementSet: AvatarMeasurementSet | null, key: string) {
  const value = getRecordValue(measurementSet?.shape_profile_json, key);
  return typeof value === "string" ? value : "";
}

function getShapeStringArray(measurementSet: AvatarMeasurementSet | null, key: string) {
  const value = getRecordValue(measurementSet?.shape_profile_json, key);
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : [];
}

function getRecordValue(input: unknown, key: string) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return undefined;
  }

  return (input as Record<string, unknown>)[key];
}

function SelectedGarmentTile({
  garment,
  position
}: {
  garment: GarmentListItem | null;
  position: AvatarTilePosition;
}) {
  if (!garment) return null;

  return (
    <div
      className="absolute w-20 md:w-32"
      style={{
        left: `${position.x}%`,
        top: `${position.y}%`,
        transform: `translate(-50%, -50%) scale(${position.scale})`
      }}
    >
      <CutoutTile src={garment.preview_url ?? null} alt={displayGarmentName(garment)} sizes="128px" />
    </div>
  );
}

function PlacementSlider({
  label,
  value,
  min,
  max,
  step = 1,
  disabled,
  onChange
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="flex items-center justify-between text-body text-slate">
        {label}
        <span className="text-numeral-sm text-ink">{value.toFixed(step < 1 ? 2 : 0)}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-11 w-full accent-oxblood disabled:opacity-45"
      />
    </label>
  );
}

function getGarmentPosition(
  layout: AvatarLayout,
  slot: AvatarSlot,
  garment: GarmentListItem | null
) {
  if (!garment?.id) {
    return defaultAvatarTilePositions[slot];
  }

  return layout.garment_positions[slot]?.[garment.id as string] ?? defaultAvatarTilePositions[slot];
}

function setGarmentPosition(
  layout: AvatarLayout,
  slot: AvatarSlot,
  garmentId: string,
  position: AvatarTilePosition
): AvatarLayout {
  return normalizeAvatarLayout({
    ...layout,
    garment_positions: {
      ...layout.garment_positions,
      [slot]: {
        ...(layout.garment_positions[slot] ?? {}),
        [garmentId]: position
      }
    }
  });
}
