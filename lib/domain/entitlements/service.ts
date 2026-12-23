import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getRequiredUser } from "@/lib/auth";
import type { ServiceContext } from "@/lib/domain/service-context";
import type { Database } from "@/types/database";
import {
  entitlementFeatures,
  type EntitlementFeature,
  type PlanTier,
  type UserEntitlements,
  userEntitlementsSchema
} from "@/lib/domain/entitlements";

type UserEntitlementsRow = Database["public"]["Tables"]["user_entitlements"]["Row"];

export class FeatureAccessError extends Error {
  readonly statusCode = 403;

  constructor(message: string) {
    super(message);
    this.name = "FeatureAccessError";
  }
}

function buildDefaultEntitlements(userId: string): UserEntitlements {
  const defaultTimestamp = new Date(0).toISOString();

  return {
    user_id: userId,
    plan_tier: "free",
    feature_labels_enabled: false,
    receipt_ocr_enabled: false,
    product_url_ingestion_enabled: false,
    outfit_decomposition_enabled: false,
    billing_provider: null,
    billing_customer_id: null,
    billing_subscription_id: null,
    billing_status: null,
    created_at: defaultTimestamp,
    updated_at: defaultTimestamp
  };
}

export const getUserEntitlements = cache(async (ctx?: ServiceContext): Promise<UserEntitlements> => {
  const user = ctx ? { id: ctx.userId } : await getRequiredUser();
  const supabase = ctx ? ctx.supabase : await createClient();
  const { data, error } = await supabase
    .from("user_entitlements")
    .select(
      "user_id,plan_tier,feature_labels_enabled,receipt_ocr_enabled,product_url_ingestion_enabled,outfit_decomposition_enabled,billing_provider,billing_customer_id,billing_subscription_id,billing_status,created_at,updated_at"
    )
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    return buildDefaultEntitlements(user.id);
  }

  const entitlements = userEntitlementsSchema.parse(data satisfies UserEntitlementsRow);
  return {
    ...entitlements,
    // Every paid plan reads receipts, but Pro rows saved before December 2026 say otherwise.
    receipt_ocr_enabled: entitlements.receipt_ocr_enabled || hasPaidPlan(entitlements)
  };
});

export function isFeatureEnabled(
  entitlements: UserEntitlements,
  feature: EntitlementFeature
) {
  return Boolean(entitlements[feature]);
}

export async function getPlanTier(): Promise<PlanTier> {
  const entitlements = await getUserEntitlements();
  return entitlements.plan_tier;
}

export async function canUseReceiptOcr(): Promise<boolean> {
  const entitlements = await getUserEntitlements();
  return isFeatureEnabled(entitlements, entitlementFeatures.receiptOcr);
}

export async function canUseFeatureLabels(ctx?: ServiceContext): Promise<boolean> {
  const entitlements = await getUserEntitlements(ctx);
  return isFeatureEnabled(entitlements, entitlementFeatures.featureLabels);
}

export function isBillingLapsed(entitlements: UserEntitlements) {
  return entitlements.billing_status === "payment_failed" || entitlements.billing_status === "lapsed";
}

export function hasPaidPlan(entitlements: UserEntitlements) {
  return entitlements.plan_tier === "pro" || entitlements.plan_tier === "premium";
}

export async function assertPaidPlanAccess(featureName: string): Promise<UserEntitlements> {
  const entitlements = await getUserEntitlements();

  if (!hasPaidPlan(entitlements)) {
    throw new FeatureAccessError(
      `${featureName} is available on paid plans. Upgrade to Pro or Premium to unlock it.`
    );
  }

  return entitlements;
}

export async function assertFeatureLabelsAccess(ctx?: ServiceContext): Promise<UserEntitlements> {
  const entitlements = await getUserEntitlements(ctx);

  if (!isFeatureEnabled(entitlements, entitlementFeatures.featureLabels)) {
    throw new FeatureAccessError(
      "Automatic photo feature labelling is a Premium feature. You can still upload the photo and fill in the garment details manually."
    );
  }

  return entitlements;
}
