"use client";

import { useState } from "react";
import { HairlineListRow, PillButton, Tag, TextLink } from "@/components/garderobe";
import { PageSection } from "@/components/garderobe/templates";
import type { UserEntitlements } from "@/lib/domain/entitlements";
import { PLUS_FEATURE_COPY } from "@/components/garderobe/account/paywall-interrupt-sheet";
import { startPlusCheckoutAction } from "@/app/account/billing-actions";

type PlanSectionProps = {
  entitlements: UserEntitlements;
  checkoutEnabled: boolean;
};

export function PlanSection({ entitlements, checkoutEnabled }: PlanSectionProps) {
  const [expanded, setExpanded] = useState(false);
  const isPaid = entitlements.plan_tier !== "free";

  const features = [
    { label: "As many pieces as you like", included: true },
    { label: "Outfit suggestions", included: true },
    { label: "Automatic labels for new pieces", included: entitlements.feature_labels_enabled },
    { label: "Reading receipts from a photo", included: entitlements.receipt_ocr_enabled },
    { label: "Adding a piece from a product link", included: entitlements.product_url_ingestion_enabled },
    { label: "Splitting an outfit photo into pieces", included: entitlements.outfit_decomposition_enabled },
    { label: PLUS_FEATURE_COPY.analytics.description, included: isPaid },
    { label: PLUS_FEATURE_COPY.in_store_scan.description, included: isPaid },
    { label: PLUS_FEATURE_COPY.trend_calls.description, included: isPaid },
    { label: PLUS_FEATURE_COPY.availability.description, included: isPaid }
  ];

  return (
    <PageSection title="your plan" action={<Tag tone={isPaid ? "strong" : "neutral"}>{entitlements.plan_tier}</Tag>}>
      {checkoutEnabled && !isPaid ? (
        <form action={startPlusCheckoutAction}>
          <p className="pb-s14 text-body text-slate">
            Garderobe plus is A$69 a year. The wardrobe itself stays free.
          </p>
          <PillButton type="submit" size="compact" variant="neutral" fullWidth={false}>
            upgrade plan
          </PillButton>
        </form>
      ) : null}

      <TextLink type="button" aria-expanded={expanded} onClick={() => setExpanded((current) => !current)}>
        {expanded ? "hide what is included" : "see what is included"}
      </TextLink>
      {expanded ? (
        <ul>
          {features.map((feature, index) => (
            <li key={feature.label}>
              <HairlineListRow last={index === features.length - 1} className="items-baseline justify-between">
                <span className={`text-body ${feature.included ? "text-ink" : "text-ink-meta"}`}>{feature.label}</span>
                <span className="shrink-0 text-meta text-ink-meta">{feature.included ? "included" : "plus only"}</span>
              </HairlineListRow>
            </li>
          ))}
        </ul>
      ) : null}
    </PageSection>
  );
}
