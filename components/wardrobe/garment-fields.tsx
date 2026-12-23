"use client";

import { useState } from "react";
import { Field } from "@/components/garderobe";
import { canonicalWardrobeColours } from "@/lib/domain/wardrobe/colours";
import { SEASONS } from "@/lib/domain/wardrobe/piece";
import type { GarmentListItem } from "@/lib/domain/wardrobe/service";

type Defaults = Partial<GarmentListItem>;

const PAIR = "grid grid-cols-2 gap-s14";

/** What a piece is. Shared by adding a piece and editing one. */
export function IdentityFields({ defaults = {} }: { defaults?: Defaults }) {
  return (
    <>
      <Field label="name" name="title" defaultValue={defaults.title ?? ""} placeholder="Black long sleeve top" optional />
      <div className={PAIR}>
        <Field label="category" name="category" defaultValue={defaults.category ?? ""} placeholder="top" required />
        <Field label="type" name="subcategory" defaultValue={defaults.subcategory ?? ""} placeholder="long sleeve" optional />
      </div>
      <Field label="brand" name="brand" defaultValue={defaults.brand ?? ""} optional />
      <ColourField defaultValue={defaults.primary_colour_family ?? ""} />
    </>
  );
}

/** How a piece fits and when it is worn. */
export function WearingFields({ defaults = {} }: { defaults?: Defaults }) {
  return (
    <>
      <div className={PAIR}>
        <Field label="fabric" name="material" defaultValue={defaults.material ?? ""} placeholder="wool blend" optional />
        <Field label="size" name="size" defaultValue={defaults.size ?? ""} placeholder="AU 10" optional />
        <Field label="fit" name="fit" defaultValue={defaults.fit ?? ""} placeholder="relaxed" optional />
        <Field
          label="dress code"
          name="formality_level"
          defaultValue={defaults.formality_level ?? ""}
          placeholder="smart casual"
          optional
        />
      </div>
      <SeasonField defaultValue={defaults.seasonality} />
    </>
  );
}

export function PurchaseFields({ defaults = {}, currency = "" }: { defaults?: Defaults; currency?: string }) {
  return (
    <div className={PAIR}>
      <Field
        label="price paid"
        name="purchase_price"
        type="number"
        inputMode="decimal"
        min="0"
        step="0.01"
        defaultValue={defaults.purchase_price ?? ""}
        optional
      />
      <Field
        label="currency"
        name="purchase_currency"
        defaultValue={defaults.purchase_currency ?? currency}
        placeholder="AUD"
        maxLength={3}
        optional
      />
      <Field label="bought on" name="purchase_date" type="date" defaultValue={defaults.purchase_date ?? ""} optional />
      <Field label="shop" name="retailer" defaultValue={defaults.retailer ?? ""} optional />
    </div>
  );
}

/** One main colour, or none. Pressing the chosen colour again clears it. */
function ColourField({ defaultValue }: { defaultValue: string }) {
  const [chosen, setChosen] = useState(defaultValue);

  return (
    <fieldset className="min-w-0">
      <legend className="flex w-full items-baseline justify-between gap-s14 pb-s8 text-body text-ink">
        main colour
        <span className="text-meta text-ink-meta">{chosen || "optional"}</span>
      </legend>
      <input type="hidden" name="primary_colour_family" value={chosen} />
      <div className="-ml-s4 flex flex-wrap">
        {canonicalWardrobeColours.map((colour) => {
          const isChosen = chosen === colour.family;
          return (
            <button
              key={colour.family}
              type="button"
              aria-pressed={isChosen}
              aria-label={colour.family}
              title={colour.family}
              onClick={() => setChosen(isChosen ? "" : colour.family)}
              className="flex size-11 items-center justify-center rounded-full"
            >
              <span
                aria-hidden="true"
                className={`size-7 rounded-full border border-line-control ${isChosen ? "outline-2 outline-offset-2 outline-oxblood" : ""}`}
                style={{ backgroundColor: colour.hex }}
              />
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function SeasonField({ defaultValue = [] }: { defaultValue?: string[] }) {
  return (
    <fieldset className="min-w-0">
      <legend className="flex w-full items-baseline justify-between gap-s14 pb-s8 text-body text-ink">
        seasons
        <span className="text-meta text-ink-meta">optional</span>
      </legend>
      <div className="flex flex-wrap gap-s8">
        {SEASONS.map((season) => (
          <label
            key={season}
            className={[
              "relative inline-flex min-h-8 cursor-pointer items-center rounded-pill border border-line-control px-3 text-meta text-slate press",
              "hover:border-ink hover:text-ink has-checked:border-ink has-checked:bg-ink has-checked:font-medium has-checked:text-cream",
              "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-oxblood pointer-coarse:min-h-11"
            ].join(" ")}
          >
            <input
              type="checkbox"
              name="seasonality"
              value={season}
              defaultChecked={defaultValue.includes(season)}
              className="sr-only"
            />
            {season}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
