import { readableLabel } from "@/lib/domain/wardrobe/piece";

export type ImportedFact = {
  label: string;
  value: string | null;
  /** Set for the price, which the screen formats. */
  price?: { amount: number; currency: string | null };
  /** Where a guess came from. Null when the shop's own page said so. */
  note: string | null;
};

export type ImportSummary = { shop: string | null; facts: ImportedFact[] };

const FIELDS = ["title", "category", "colour", "brand", "retailer", "price"] as const;

const SOURCE_NOTES: Record<string, string | null> = {
  "retailer metadata": null,
  "manual hint": "from the name you typed",
  "hostname fallback": "guessed from the web address",
  "category fallback": "guessed from the category",
  "URL fallback": "guessed from the web address",
  unavailable: "not on the page"
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === "string" && value.trim() ? value : null);

/** What a product link told us about a piece, and where each fact came from. */
export function readImportSummary(metadata: unknown): ImportSummary | null {
  if (!isRecord(metadata) || metadata.source_type !== "product_url") return null;
  const summary = metadata.import_summary;
  if (!isRecord(summary)) return null;

  const facts = FIELDS.flatMap((label): ImportedFact[] => {
    const entry = summary[label];
    if (!isRecord(entry)) return [];

    const source = text(entry.source);
    const isPrice = label === "price" && typeof entry.value === "number";
    const value = text(entry.value);
    if (!source && !value && !isPrice) return [];

    return [
      {
        label,
        value,
        ...(isPrice ? { price: { amount: entry.value as number, currency: text(entry.currency) } } : {}),
        note: source ? (source in SOURCE_NOTES ? SOURCE_NOTES[source] : readableLabel(source)) : "source unknown"
      }
    ];
  });

  return facts.length ? { shop: text(summary.source_label), facts } : null;
}
