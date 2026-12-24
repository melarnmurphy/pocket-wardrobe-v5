import { z } from "zod";

const optionalUrl = z.preprocess((value) => {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length ? trimmed : undefined;
}, z.string().url().optional());

const optionalString = z.preprocess((value) => {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length ? trimmed : undefined;
}, z.string().min(1).optional());

const optionalCsvString = z.preprocess((value) => {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length ? trimmed : undefined;
}, z.string().min(1).optional());

const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  NEXT_PUBLIC_PREMIUM_UPGRADE_URL: optionalUrl,
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: optionalString
});

const serverEnvSchema = publicEnvSchema.extend({
  PIPELINE_SERVICE_URL: z.string().url().default("http://localhost:8000"),
  OPENAI_API_KEY: z.string().min(1),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  WEATHERAPI_KEY: optionalString,
  OPEN_METEO_API_KEY: optionalString,
  WEATHER_PROVIDER_DEFAULT: z.enum(["weatherapi", "open-meteo"]).optional(),
  BILLING_PROVIDER: z.enum(["stripe"]).optional(),
  BILLING_SYNC_SECRET: optionalString,
  STRIPE_SECRET_KEY: optionalString,
  STRIPE_WEBHOOK_SECRET: optionalString,
  STRIPE_PLUS_ANNUAL_PRICE_ID: optionalString,
  // Open-source trend discovery adapter. Point this at a private SearXNG
  // instance, for example http://localhost:8080 in local development.
  SEARXNG_BASE_URL: optionalUrl,
  // Legacy Tavily web-search adapter. Kept optional for older/manual callers.
  TAVILY_API_KEY: optionalString,
  // OpenRouter (Perplexity Sonar, Grok via OpenRouter, other :online models).
  OPENROUTER_API_KEY: optionalString,
  OPENROUTER_TREND_MODEL: optionalString,
  // Structured extraction / story naming. Default is OpenRouter's discounted Solar Pro 4.
  OPENROUTER_CHAT_MODEL: optionalString,
  OPENROUTER_INGESTION_MODEL: optionalString,
  OPENROUTER_INGESTION_FALLBACK_MODEL: optionalString,
  // Direct xAI / Grok grounding.
  XAI_API_KEY: optionalString,
  XAI_TREND_MODEL: optionalString,
  // Shared secret for cron routes (Vercel passes as Authorization: Bearer <value>).
  CRON_SECRET: optionalString,
  // Shared secret for the inbound-receipts webhook (app/api/receipts/inbound).
  // Unset until a real inbound-email provider is chosen and connected.
  RECEIPTS_INBOUND_SECRET: optionalString
});

const billingEnvSchema = z.object({
  BILLING_PROVIDER: z.enum(["stripe"]).optional(),
  BILLING_SYNC_SECRET: optionalString,
  ADMIN_EMAILS: optionalCsvString
});

/** Its own schema, so that a deployment without an email provider still starts. */
const emailEnvSchema = z.object({ RESEND_API_KEY: optionalString, EMAIL_FROM: optionalString });

const LOCAL_BACKEND_URL = "http://localhost:8001";

/**
 * The Python API that owns the marketplace rules (backend/). It has its own
 * schema so that calling it does not depend on unrelated keys. A deployment
 * without the address fails loudly rather than calling localhost.
 */
const backendEnvSchema = z.object({
  BACKEND_URL: optionalUrl.transform((url, context) => {
    if (url) return url;
    if (process.env.NODE_ENV !== "production") return LOCAL_BACKEND_URL;
    context.addIssue({ code: z.ZodIssueCode.custom, message: "BACKEND_URL is required in production." });
    return z.NEVER;
  })
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;
export type BillingEnv = z.infer<typeof billingEnvSchema>;
export type BackendEnv = z.infer<typeof backendEnvSchema>;

export function getPublicEnv(): PublicEnv {
  return publicEnvSchema.parse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_PREMIUM_UPGRADE_URL: process.env.NEXT_PUBLIC_PREMIUM_UPGRADE_URL,
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
  });
}

export function getServerEnv(): ServerEnv {
  return serverEnvSchema.parse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    PIPELINE_SERVICE_URL: process.env.PIPELINE_SERVICE_URL,
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    WEATHERAPI_KEY: process.env.WEATHERAPI_KEY,
    OPEN_METEO_API_KEY: process.env.OPEN_METEO_API_KEY,
    WEATHER_PROVIDER_DEFAULT: process.env.WEATHER_PROVIDER_DEFAULT,
    NEXT_PUBLIC_PREMIUM_UPGRADE_URL: process.env.NEXT_PUBLIC_PREMIUM_UPGRADE_URL,
    BILLING_PROVIDER: process.env.BILLING_PROVIDER,
    BILLING_SYNC_SECRET: process.env.BILLING_SYNC_SECRET,
    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
    STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,
    STRIPE_PLUS_ANNUAL_PRICE_ID: process.env.STRIPE_PLUS_ANNUAL_PRICE_ID,
    SEARXNG_BASE_URL: process.env.SEARXNG_BASE_URL,
    TAVILY_API_KEY: process.env.TAVILY_API_KEY,
    OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
    OPENROUTER_TREND_MODEL: process.env.OPENROUTER_TREND_MODEL,
    OPENROUTER_CHAT_MODEL: process.env.OPENROUTER_CHAT_MODEL,
    OPENROUTER_INGESTION_MODEL: process.env.OPENROUTER_INGESTION_MODEL,
    OPENROUTER_INGESTION_FALLBACK_MODEL: process.env.OPENROUTER_INGESTION_FALLBACK_MODEL,
    XAI_API_KEY: process.env.XAI_API_KEY,
    XAI_TREND_MODEL: process.env.XAI_TREND_MODEL,
    CRON_SECRET: process.env.CRON_SECRET,
    RECEIPTS_INBOUND_SECRET: process.env.RECEIPTS_INBOUND_SECRET
  });
}

export function getBillingEnv(): BillingEnv {
  return billingEnvSchema.parse({
    BILLING_PROVIDER: process.env.BILLING_PROVIDER,
    BILLING_SYNC_SECRET: process.env.BILLING_SYNC_SECRET,
    ADMIN_EMAILS: process.env.ADMIN_EMAILS
  });
}

/** Null until both settings exist, which means that no email is sent. */
export function getEmailEnv(): { apiKey: string; from: string } | null {
  const { RESEND_API_KEY, EMAIL_FROM } = emailEnvSchema.parse({
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    EMAIL_FROM: process.env.EMAIL_FROM
  });
  return RESEND_API_KEY && EMAIL_FROM ? { apiKey: RESEND_API_KEY, from: EMAIL_FROM } : null;
}

export function getBackendEnv(): BackendEnv {
  return backendEnvSchema.parse({ BACKEND_URL: process.env.BACKEND_URL });
}
