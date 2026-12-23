import { PillLink, Tag } from "@/components/garderobe";

/** What a paid plan adds, on the one blush highlight of a page. */
export function PremiumUpsellCard({
  title,
  description,
  features,
  upgradeUrl,
  checkoutEnabled,
  compact = false
}: {
  title: string;
  description: string;
  features: readonly string[];
  upgradeUrl: string | null;
  checkoutEnabled: boolean;
  compact?: boolean;
}) {
  return (
    <section className={`rounded-control bg-blush ${compact ? "p-s20" : "p-s20 md:p-s32"}`}>
      <h3 className="text-statement text-blush-ink">{title}</h3>
      <p className="pt-s8 text-body text-blush-mid">{description}</p>

      <ul className="pt-s14">
        {features.map((feature) => (
          <li key={feature} className="border-b border-blush-ink/15 py-s8 text-body text-blush-ink last:border-0">
            {feature}
          </li>
        ))}
      </ul>

      <div className="pt-s14">
        {checkoutEnabled && upgradeUrl ? (
          <PillLink href={upgradeUrl} target="_blank" rel="noreferrer" variant="neutral" size="compact" fullWidth={false}>
            upgrade to plus
          </PillLink>
        ) : (
          <Tag tone="strong">not on sale yet</Tag>
        )}
      </div>
    </section>
  );
}
