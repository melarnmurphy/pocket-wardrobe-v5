"use client";

import { Field, FieldError } from "@/components/garderobe/field";
import { PillButton } from "@/components/garderobe/pill-button";
import type { WardrobeAction } from "@/components/wardrobe/types";
import { submitTo, toastResult, useWardrobeAction } from "@/components/wardrobe/use-wardrobe-action";
import { formatPrice } from "@/lib/ui/format-price";

type PricePanelProps = {
  garmentId: string;
  currentPrice: number | null;
  currentCurrency: string | null;
  /** Where the price came from, such as "from a receipt". */
  source?: string | null;
  setPriceAction: WardrobeAction;
};

/** What was paid for a piece, and a field to correct it. */
export function PricePanel({ garmentId, currentPrice, currentCurrency, source, setPriceAction }: PricePanelProps) {
  const currency = currentCurrency ?? "AUD";
  const { dispatch, isPending, error } = useWardrobeAction(setPriceAction, (result) => {
    if (result.status === "success") toastResult(result, "The price is saved.");
  });

  return (
    <form onSubmit={submitTo(dispatch)} className="flex flex-col gap-s20">
      <div>
        <p className={`text-numeral-md ${currentPrice === null ? "text-ink-meta" : "text-ink"}`}>
          {currentPrice === null ? "add later" : formatPrice(currentPrice, currency)}
        </p>
        {source ? <p className="pt-s8 text-meta text-ink-meta">{source}</p> : null}
      </div>
      <input type="hidden" name="garment_id" value={garmentId} />
      <input type="hidden" name="currency" value={currency} />
      <div className="flex items-end gap-s8">
        <Field
          label={currency === "AUD" ? "price paid, in dollars" : `price paid, in ${currency}`}
          type="number"
          inputMode="decimal"
          name="price"
          step="0.01"
          min="0"
          defaultValue={currentPrice ?? ""}
          required
          className="min-w-0 flex-1"
        />
        <PillButton
          type="submit"
          size="compact"
          variant="secondary"
          fullWidth={false}
          pending={isPending}
          pendingLabel="saving"
        >
          save
        </PillButton>
      </div>
      {error ? <FieldError>{error}</FieldError> : null}
    </form>
  );
}
