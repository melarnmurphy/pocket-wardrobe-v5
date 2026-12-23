import { formatAud } from "@/components/garderobe/format";

/** Garment prices are stored in dollars, or in the currency that was paid. */
export function formatPrice(amount: number, currency?: string | null): string {
  if (!currency || currency === "AUD") return formatAud(Math.round(amount * 100));

  return new Intl.NumberFormat("en-AU", { style: "currency", currency, currencyDisplay: "code" })
    .format(amount)
    .replace(/\u00a0/g, " ");
}
