import { PanelSection } from "@/components/wardrobe/panel-section";
import { readImportSummary } from "@/lib/domain/wardrobe/import-summary";
import { formatPrice } from "@/lib/ui/format-price";

/** What came from the product link, with a note on every fact that was guessed. */
export function ImportSummarySection({ metadata }: { metadata: unknown }) {
  const summary = readImportSummary(metadata);
  if (!summary) return null;

  return (
    <PanelSection title={summary.shop ? `from ${summary.shop}` : "from the product link"}>
      <dl className="flex flex-col">
        {summary.facts.map((fact) => (
          <div key={fact.label} className="flex justify-between gap-s20 border-b border-line py-s14 last:border-0">
            <dt className="text-body text-slate">{fact.label}</dt>
            <dd className="min-w-0 text-right text-body text-ink">
              {fact.price ? formatPrice(fact.price.amount, fact.price.currency) : (fact.value ?? "not found")}
              {fact.note ? <span className="block pt-s4 text-meta text-ink-meta">{fact.note}</span> : null}
            </dd>
          </div>
        ))}
      </dl>
    </PanelSection>
  );
}
