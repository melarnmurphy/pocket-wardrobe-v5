-- Pocket Wardrobe schema.sql
-- Opinionated Supabase/Postgres schema for a wardrobe operating system.
-- Includes wardrobe, lookbook, outfits, style rules, colour intelligence,
-- trend intelligence, async job tracking, helper functions, indexes, RLS,
-- and storage bucket setup.

begin;

-- Extensions
create extension if not exists pgcrypto;
create extension if not exists vector;

-- =============================================================================
-- Utility functions
-- =============================================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.recalculate_garment_cost_per_wear(p_garment_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_purchase_price numeric(12,2);
  v_wear_count integer;
begin
  select purchase_price, wear_count
  into v_purchase_price, v_wear_count
  from public.garments
  where id = p_garment_id;

  update public.garments
  set cost_per_wear = case
    when v_purchase_price is null then null
    when greatest(coalesce(v_wear_count, 0), 1) = 0 then null
    else round(v_purchase_price / greatest(coalesce(v_wear_count, 0), 1), 2)
  end,
      updated_at = now()
  where id = p_garment_id;
end;
$$;

create or replace function public.sync_garment_wear_stats_from_events()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_garment_id uuid;
begin
  -- union removes the duplicate when the garment has not changed. The order
  -- stops two opposite moves from locking the garments in opposite orders.
  for v_garment_id in
    select affected.garment_id
    from (
      select new.garment_id as garment_id where tg_op <> 'DELETE'
      union
      select old.garment_id where tg_op <> 'INSERT'
    ) affected
    order by affected.garment_id
  loop
    -- An aggregate without "group by" returns one row even for no events, so a
    -- garment left with no wears goes back to zero and a null date.
    update public.garments g
    set wear_count = stats.wear_count,
        last_worn_at = stats.last_worn_at,
        updated_at = now()
    from (
      select count(*)::integer as wear_count, max(we.worn_at) as last_worn_at
      from public.wear_events we
      where we.garment_id = v_garment_id
    ) stats
    where g.id = v_garment_id;

    perform public.recalculate_garment_cost_per_wear(v_garment_id);
  end loop;

  return coalesce(new, old);
end;
$$;

create or replace function public.handle_garment_price_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.purchase_price is distinct from old.purchase_price
     or new.wear_count is distinct from old.wear_count then
    perform public.recalculate_garment_cost_per_wear(new.id);
  end if;
  return new;
end;
$$;

create or replace function public.is_global_rule(rule_scope text)
returns boolean
language sql
immutable
as $$
  select rule_scope = 'global'
$$;

-- =============================================================================
-- Core wardrobe tables
-- =============================================================================

create table if not exists public.garments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text,
  description text,
  brand text,
  category text not null,
  subcategory text,
  pattern text,
  material text,
  size text,
  fit text,
  formality_level text,
  seasonality text[] not null default '{}',
  wardrobe_status text not null default 'active'
    check (wardrobe_status in ('active', 'archived', 'in_laundry', 'packed', 'sold', 'donated', 'unavailable')),
  -- Availability (9a) and the let-go list (9b) — see migration 024. Distinct from
  -- wardrobe_status: a piece stays in the wardrobe and in counts while merely
  -- unavailable, and only leaves on archival, tracked separately from wear history.
  availability text not null default 'wearable'
    check (availability in (
      'wearable', 'in the wash', 'at the tailor', 'lent out', 'packed', 'listed for sale'
    )),
  archived_at timestamptz,
  archive_reason text,
  -- Soft delete and merge (migration 035). A deleted piece leaves the counts.
  deleted_at timestamptz,
  merged_into_id uuid references public.garments(id),
  let_go_reason text
    check (let_go_reason is null or let_go_reason in (
      'never worn', 'does not fit', 'not me anymore', 'worn out', 'duplicate'
    )),
  let_go_added_at timestamptz,
  let_go_estimate_cents integer check (let_go_estimate_cents is null or let_go_estimate_cents >= 0),
  -- how a price arrived — forwarded email, docket, pasted link, or typed by hand (migration 026)
  price_source text check (price_source is null or price_source in ('store', 'receipt', 'manual')),
  purchase_price numeric(12,2),
  purchase_currency text,
  purchase_date date,
  retailer text,
  wear_count integer not null default 0,
  last_worn_at timestamptz,
  cost_per_wear numeric(12,2),
  favourite_score numeric(5,2),
  versatility_score numeric(5,2),
  embedding vector(768),
  extraction_metadata_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.garment_sources (
  id uuid primary key default gen_random_uuid(),
  garment_id uuid references public.garments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  source_type text not null check (
    source_type in (
      -- how a garment itself entered the wardrobe
      'direct_upload',
      'product_url',
      'website_image',
      'outfit_decomposition',
      'manual_entry',
      -- how a price attached to a garment — no retailer logins, see migration 023
      'forwarded_email',
      'read_email',
      'docket_photo',
      'pdf',
      'screenshot',
      'resale_account',
      'receipt'
    )
  ),
  original_url text,
  storage_path text,
  raw_text text,
  source_metadata_json jsonb not null default '{}'::jsonb,
  parse_status text not null default 'pending'
    check (parse_status in ('pending', 'processing', 'completed', 'failed', 'requires_review')),
  confidence numeric(5,2),
  created_at timestamptz not null default now()
);

create table if not exists public.garment_images (
  id uuid primary key default gen_random_uuid(),
  garment_id uuid not null references public.garments(id) on delete cascade,
  image_type text not null check (
    image_type in ('original', 'cutout', 'cropped', 'thumbnail')
  ),
  storage_path text not null,
  width integer,
  height integer,
  created_at timestamptz not null default now()
);

create table if not exists public.garment_drafts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source_id uuid not null references public.garment_sources(id) on delete cascade,
  draft_payload_json jsonb not null,
  confidence numeric(5,2),
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'rejected', 'expired')),
  created_at timestamptz not null default now()
);

create table if not exists public.wear_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  garment_id uuid not null references public.garments(id) on delete cascade,
  worn_at timestamptz not null default now(),
  occasion text,
  notes text,
  photo_storage_path text,
  outfit_id uuid,
  created_at timestamptz not null default now()
);

-- =============================================================================
-- Lookbook and outfits
-- =============================================================================

create table if not exists public.lookbook_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text,
  description text,
  source_type text not null
    check (source_type in ('manual', 'uploaded_image', 'editorial_reference', 'wishlist', 'ai_generated', 'outfit_reference')),
  source_url text,
  image_path text,
  aesthetic_tags text[] not null default '{}',
  occasion_tags text[] not null default '{}',
  -- 15a/w3a wishlist (source_type = 'wishlist') — see migration 033.
  price_cents integer check (price_cents is null or price_cents >= 0),
  original_price_cents integer check (original_price_cents is null or original_price_cents >= 0),
  currency text not null default 'AUD',
  category text,
  colour_family text,
  size text,
  watch_price boolean not null default true,
  resolved_state text not null default 'manual'
    check (resolved_state in ('resolving', 'resolved', 'manual', 'failed')),
  bought_garment_id uuid references public.garments(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.lookbook_items (
  id uuid primary key default gen_random_uuid(),
  lookbook_entry_id uuid not null references public.lookbook_entries(id) on delete cascade,
  garment_id uuid references public.garments(id) on delete set null,
  desired_item_json jsonb,
  role text,
  created_at timestamptz not null default now(),
  constraint lookbook_items_has_reference check (
    garment_id is not null or desired_item_json is not null
  )
);

create table if not exists public.outfits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text,
  occasion text,
  dress_code text,
  planned_for date,
  weather_context_json jsonb not null default '{}'::jsonb,
  explanation text,
  explanation_json jsonb not null default '{}'::jsonb,
  source_type text not null default 'generated'
    check (source_type in ('generated', 'manual', 'imported', 'planner')),
  created_at timestamptz not null default now()
);

create table if not exists public.outfit_items (
  id uuid primary key default gen_random_uuid(),
  outfit_id uuid not null references public.outfits(id) on delete cascade,
  garment_id uuid not null references public.garments(id) on delete cascade,
  role text not null check (
    role in ('top', 'bottom', 'dress', 'outerwear', 'shoes', 'accessory', 'bag', 'jewellery', 'other')
  ),
  created_at timestamptz not null default now(),
  -- the look canvas (6d, w1b) — see migration 027
  placement_x numeric(6,4) check (placement_x is null or (placement_x >= 0 and placement_x <= 1)),
  placement_y numeric(6,4) check (placement_y is null or (placement_y >= 0 and placement_y <= 1)),
  placement_z integer,
  placement_scale numeric(5,3) check (placement_scale is null or placement_scale > 0),
  placement_rotation numeric(6,2),
  unique (outfit_id, garment_id, role)
);

alter table public.wear_events
  add constraint wear_events_outfit_id_fkey
  foreign key (outfit_id) references public.outfits(id) on delete set null;

-- =============================================================================
-- Colour intelligence
-- =============================================================================

create table if not exists public.colours (
  id uuid primary key default gen_random_uuid(),
  hex text not null unique,
  rgb_r integer not null check (rgb_r between 0 and 255),
  rgb_g integer not null check (rgb_g between 0 and 255),
  rgb_b integer not null check (rgb_b between 0 and 255),
  lab_l numeric(8,4),
  lab_a numeric(8,4),
  lab_b numeric(8,4),
  lch_l numeric(8,4),
  lch_c numeric(8,4),
  lch_h numeric(8,4),
  family text not null,
  undertone text check (undertone in ('warm', 'cool', 'neutral') or undertone is null),
  saturation_band text check (saturation_band in ('low', 'medium', 'high') or saturation_band is null),
  lightness_band text check (lightness_band in ('low', 'medium', 'high') or lightness_band is null),
  neutral_flag boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.garment_colours (
  id uuid primary key default gen_random_uuid(),
  garment_id uuid not null references public.garments(id) on delete cascade,
  colour_id uuid not null references public.colours(id) on delete cascade,
  dominance numeric(5,4) not null check (dominance >= 0 and dominance <= 1),
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.colour_relationships (
  id uuid primary key default gen_random_uuid(),
  colour_id_a uuid not null references public.colours(id) on delete cascade,
  colour_id_b uuid not null references public.colours(id) on delete cascade,
  relationship_type text not null check (
    relationship_type in (
      'complementary',
      'analogous',
      'split_complementary',
      'triadic',
      'tonal',
      'neutral_pairing',
      'high_contrast',
      'low_contrast',
      'monochrome',
      'warm_cool_balance'
    )
  ),
  score numeric(5,4) not null,
  created_at timestamptz not null default now(),
  unique (colour_id_a, colour_id_b, relationship_type)
);

-- =============================================================================
-- Style rules / knowledge graph
-- =============================================================================

create table if not exists public.style_rules (
  id uuid primary key default gen_random_uuid(),
  rule_type text not null,
  subject_type text not null,
  subject_value text not null,
  predicate text not null,
  object_type text not null,
  object_value text not null,
  weight numeric(5,2) not null default 1.0,
  rule_scope text not null default 'global'
    check (rule_scope in ('global', 'user')),
  user_id uuid references auth.users(id) on delete cascade,
  explanation text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint style_rules_user_scope_consistency check (
    (rule_scope = 'global' and user_id is null)
    or
    (rule_scope = 'user' and user_id is not null)
  )
);

-- =============================================================================
-- Trend intelligence
-- =============================================================================

create table if not exists public.trend_sources (
  id uuid primary key default gen_random_uuid(),
  source_name text not null,
  source_type text not null check (
    source_type in (
      'rss',
      'sitemap',
      'press_release',
      'brand_newsroom',
      'manual_curated',
      'trend_report',
      'runway_coverage',
      'fashion_publication',
      'gemini_grounded',
      'tavily_search',
      'searxng_search',
      'openrouter_search',
      'xai_search',
      'firecrawl_search',
      'firecrawl_scrape',
      'crawl4ai',
      'trafilatura',
      'browser_use'
    )
  ),
  source_url text not null,
  title text not null,
  publish_date timestamptz,
  author text,
  region text,
  season text,
  raw_text_excerpt text,
  ingestion_timestamp timestamptz not null default now()
);

create table if not exists public.trend_signals (
  id uuid primary key default gen_random_uuid(),
  trend_type text not null check (
    trend_type in (
      'colour',
      'garment',
      'silhouette',
      'material',
      'pattern',
      'styling',
      'occasion',
      'aesthetic',
      'era_influence'
    )
  ),
  label text not null,
  canonical_label text,
  vertical text,
  family text,
  subfamily text,
  micro_signal text,
  house_attribution text[],
  person_attribution text[],
  normalized_attributes_json jsonb not null default '{}'::jsonb,
  season text,
  year integer,
  region text,
  source_count integer not null default 0,
  authority_score numeric(5,2),
  recency_score numeric(5,2),
  confidence_score numeric(5,2),
  trend_status text check (
    trend_status in ('candidate', 'emerging', 'confirmed', 'dominant', 'cooling', 'flat') or trend_status is null
  ),
  trend_confidence numeric(5,2),
  score_30d_delta numeric(8,4),
  first_seen_at timestamptz,
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.trend_signal_sources (
  id uuid primary key default gen_random_uuid(),
  trend_signal_id uuid not null references public.trend_signals(id) on delete cascade,
  trend_source_id uuid not null references public.trend_sources(id) on delete cascade,
  evidence_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (trend_signal_id, trend_source_id)
);

create table if not exists public.trend_colours (
  id uuid primary key default gen_random_uuid(),
  trend_signal_id uuid not null references public.trend_signals(id) on delete cascade,
  colour_id uuid references public.colours(id) on delete set null,
  source_name text not null,
  source_label text,
  source_url text,
  canonical_hex text not null,
  canonical_rgb jsonb not null,
  canonical_lab jsonb,
  canonical_lch jsonb,
  family text,
  undertone text check (undertone in ('warm', 'cool', 'neutral') or undertone is null),
  saturation_band text check (saturation_band in ('low', 'medium', 'high') or saturation_band is null),
  lightness_band text check (lightness_band in ('low', 'medium', 'high') or lightness_band is null),
  importance_score numeric(5,2),
  observed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.trend_entities (
  id uuid primary key default gen_random_uuid(),
  trend_signal_id uuid not null references public.trend_signals(id) on delete cascade,
  entity_type text not null check (
    entity_type in ('brand', 'model', 'collaboration', 'runway_reference', 'retailer_example', 'editorial_example')
  ),
  label text not null,
  normalized_label text not null,
  brand text,
  source_count integer not null default 1,
  first_seen_at timestamptz,
  last_seen_at timestamptz,
  metadata_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.trend_signal_metrics (
  id uuid primary key default gen_random_uuid(),
  trend_signal_id uuid not null references public.trend_signals(id) on delete cascade,
  metric_date date not null,
  search_interest numeric(8,4),
  search_velocity numeric(8,4),
  editorial_mentions integer not null default 0,
  editorial_source_count integer not null default 0,
  commerce_signal numeric(8,4),
  retailer_count integer not null default 0,
  resale_signal numeric(8,4),
  runway_signal numeric(8,4),
  entity_count integer not null default 0,
  composite_score numeric(8,4),
  confidence numeric(8,4),
  status text check (
    status in ('candidate', 'emerging', 'confirmed', 'dominant', 'cooling', 'flat', 'rising') or status is null
  ),
  created_at timestamptz not null default now(),
  unique (trend_signal_id, metric_date)
);

create table if not exists public.trend_stories (
  id uuid primary key default gen_random_uuid(),
  headline text not null,
  framing text,
  momentum_label text,
  dominant_type text check (
    dominant_type in ('colour_combo', 'garment_moment', 'aesthetic', 'it_girl_look', 'runway_moment')
    or dominant_type is null
  ),
  attributed_houses text[] not null default '{}',
  attributed_people text[] not null default '{}',
  signal_ids uuid[] not null default '{}',
  status text check (
    status in ('candidate', 'emerging', 'confirmed', 'dominant', 'cooling', 'flat', 'rising')
    or status is null
  ),
  confidence_score numeric(5,2),
  created_at timestamptz not null default now(),
  refreshed_at timestamptz not null default now()
);

create table if not exists public.trend_people (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  first_seen_at timestamptz not null default now(),
  mention_count integer not null default 1,
  last_seen_at timestamptz not null default now()
);

create table if not exists public.user_trend_matches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  trend_signal_id uuid not null references public.trend_signals(id) on delete cascade,
  match_type text not null check (
    match_type in ('exact_match', 'adjacent_match', 'styling_match', 'missing_piece')
  ),
  score numeric(5,2) not null,
  reasoning_json jsonb not null default '{}'::jsonb,
  story_id uuid references public.trend_stories(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (user_id, trend_signal_id, match_type)
);

create table if not exists public.trend_ingestion_jobs (
  id uuid primary key default gen_random_uuid(),
  job_type text not null check (
    job_type in ('source_ingestion', 'signal_extraction', 'aggregation', 'scoring', 'embedding_refresh', 'user_matching')
  ),
  status text not null check (
    status in ('queued', 'running', 'succeeded', 'failed', 'cancelled')
  ),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  metadata_json jsonb not null default '{}'::jsonb
);

-- =============================================================================
-- Weather and occasion support
-- =============================================================================

create table if not exists public.weather_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  location_key text not null,
  weather_date date not null,
  temp_min numeric(5,2),
  temp_max numeric(5,2),
  conditions text,
  precipitation_chance numeric(5,2),
  created_at timestamptz not null default now(),
  unique (user_id, location_key, weather_date)
);

create table if not exists public.user_entitlements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan_tier text not null default 'free'
    check (plan_tier in ('free', 'pro', 'premium')),
  feature_labels_enabled boolean not null default false,
  receipt_ocr_enabled boolean not null default false,
  product_url_ingestion_enabled boolean not null default false,
  outfit_decomposition_enabled boolean not null default false,
  billing_provider text,
  billing_customer_id text,
  billing_subscription_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.occasion_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  label text not null,
  constraints_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.avatar_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  avatar_storage_path text,
  layout_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint avatar_profiles_user_id_uq unique (user_id)
);

create table if not exists public.avatar_measurement_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  avatar_profile_id uuid references public.avatar_profiles(id) on delete set null,
  measurement_system text not null default 'metric'
    check (measurement_system in ('metric', 'imperial')),
  body_measurements_json jsonb not null default '{}'::jsonb,
  shape_profile_json jsonb not null default '{}'::jsonb,
  skin_tone_json jsonb not null default '{}'::jsonb,
  capture_method text not null default 'manual'
    check (capture_method in ('manual', 'photo_estimate', 'scan', 'partner_import')),
  source_type text not null default 'user_reported'
    check (source_type in ('user_reported', 'camera_capture', 'body_scan', 'partner_device', 'stylist_entry')),
  confidence numeric(5,2),
  status text not null default 'active'
    check (status in ('draft', 'active', 'superseded', 'archived')),
  provenance_metadata_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.garment_3d_assets (
  id uuid primary key default gen_random_uuid(),
  garment_id uuid not null references public.garments(id) on delete cascade,
  asset_type text not null
    check (asset_type in ('model', 'texture', 'material', 'simulation_preset', 'thumbnail')),
  storage_path text,
  file_format text,
  material_profile_json jsonb not null default '{}'::jsonb,
  physics_profile_json jsonb not null default '{}'::jsonb,
  renderer_metadata_json jsonb not null default '{}'::jsonb,
  source_type text not null default 'manual'
    check (source_type in ('manual', 'designer_asset', 'generated', 'partner_import', 'scan')),
  confidence numeric(5,2),
  status text not null default 'draft'
    check (status in ('draft', 'ready', 'failed', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- =============================================================================
-- Profile (phase 6 "you" — 17a/w3e). See migration 028. Deliberately not
-- avatar_profiles/avatar_measurement_sets, which are a different feature
-- (2D outfit-styling boards and provenance-tracked body-scan data).
-- =============================================================================

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  local_name text,
  suburb text,
  tops_size text,
  bottoms_size text,
  shoes_size text,
  tops_size_system text not null default 'AU' check (tops_size_system in ('AU', 'UK', 'US', 'EU')),
  bottoms_size_system text not null default 'AU' check (bottoms_size_system in ('AU', 'UK', 'US', 'EU')),
  shoes_size_system text not null default 'AU' check (shoes_size_system in ('AU', 'UK', 'US', 'EU')),
  height_cm integer check (height_cm is null or (height_cm > 0 and height_cm < 300)),
  one_size_either_way boolean not null default false,
  -- LocalPrivacy — defaults match DATA_MODEL.md exactly.
  show_suburb boolean not null default true,
  show_wear_count boolean not null default true,
  -- NearbyQuery.centre — "the user's suburb centroid, not their device"
  -- (migration 030), saved with the suburb by the
  -- Python API (backend/src/garderobe/domain/suburbs.py).
  suburb_lat numeric(9,6),
  suburb_lng numeric(9,6),
  radius_km integer not null default 30 check (radius_km >= 5 and radius_km <= 100),
  -- 6a/w4a-c onboarding — lets web and phone resume each other (migration 034)
  onboarding_completed_at timestamptz,
  -- Emails about conversations (migration 20261223094000).
  email_alerts boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 9f notifications — DATA_MODEL.md's AppNotification, scoped to kinds this
-- repo has a real trigger for (see migration 034).
create table if not exists public.app_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (
    kind in (
      'price drop', 'trend expiry', 'offer', 'sold', 'orders waiting',
      'receipt read', 'wear reminder', 'batch finished', 'message'
    )
  ),
  title text not null,
  body text not null,
  subject_kind text check (subject_kind in ('piece', 'wishlist', 'listing', 'trend', 'batch', 'thread')),
  subject_id uuid,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

-- =============================================================================
-- Optional async processing support
-- =============================================================================

create table if not exists public.processing_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  job_type text not null check (
    job_type in (
      'image_analysis',
      'receipt_parsing',
      'outfit_decomposition',
      'colour_extraction',
      'embedding_generation',
      'garment_classification',
      'photo_batch',
      'photo_batch_item'
    )
  ),
  status text not null check (
    status in ('queued', 'running', 'succeeded', 'failed', 'cancelled')
  ),
  target_table text,
  target_id uuid,
  input_payload_json jsonb not null default '{}'::jsonb,
  result_payload_json jsonb not null default '{}'::jsonb,
  error_message text,
  attempt_count integer not null default 0,
  available_at timestamptz not null default now(),
  locked_at timestamptz,
  -- 'photo_batch' progress (14a/14b) — see migration 025.
  done_count integer not null default 0,
  total_count integer not null default 0,
  draft_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.trend_follows (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  trend_signal_id uuid not null references public.trend_signals(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, trend_signal_id)
);

create table if not exists public.billing_webhook_events (
  event_id text primary key,
  event_type text not null,
  status text not null default 'processing' check (status in ('processing', 'succeeded', 'failed')),
  error_message text,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

create table if not exists public.apple_transaction_events (
  transaction_id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  original_transaction_id text,
  status text not null default 'processing' check (status in ('processing', 'succeeded', 'failed')),
  expires_at timestamptz,
  error_message text,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

-- =============================================================================
-- Local threads, read-only (phase 7). See migration 20261223090000 for the
-- nearby_listings() haversine RPC, which is omitted here, as with other
-- RPCs (match_trend_signals, match_garments_by_embedding), to keep this
-- file focused on table shape.
-- =============================================================================

create table if not exists public.local_listings (
  id uuid primary key default gen_random_uuid(),
  -- Null once the garment is deleted, so a buyer keeps the record of a sale.
  piece_id uuid references public.garments(id) on delete set null,
  seller_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'draft'
    check (status in ('draft', 'live', 'reserved', 'handover arranged', 'sold', 'expired', 'withdrawn')),
  ask_cents integer not null check (ask_cents >= 0),
  currency text not null default 'AUD',
  negotiable boolean not null default true,
  title text,
  brand text,
  condition text
    check (condition is null or condition in ('new with tags', 'like new', 'good', 'worn')),
  description text not null default '',
  -- denormalised from the piece so a buyer's unlock scoring (phase 9) never
  -- needs a cross-user read of garments, which RLS blocks.
  category text not null,
  subcategory text,
  photo_uris text[] not null default '{}',
  show_wear_count boolean not null default true,
  wear_count_at_listing integer,
  size text,
  suburb text not null,
  -- Suburb centroid. API roles have no select privilege on these two columns.
  lat numeric(9,6) not null check (lat >= -90 and lat <= 90),
  lng numeric(9,6) not null check (lng >= -180 and lng <= 180),
  views integer not null default 0,
  saves integer not null default 0,
  listed_at timestamptz,
  reserved_for_thread_id uuid,
  agreed_price_cents integer check (agreed_price_cents is null or agreed_price_cents >= 0),
  sold_at timestamptz,
  sold_for_cents integer check (sold_for_cents is null or sold_for_cents >= 0),
  blocked_reason text,
  photos_required integer not null default 2,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- =============================================================================
-- Local threads, transactional (phases 8 and 12). API roles can read these
-- tables but not write to them. Every write goes through the functions in
-- migration 20261223090000, such as start_thread() and confirm_handover(),
-- which are omitted here as with other RPCs. No payment code anywhere:
-- payment_method and paid_cents on handovers are records, never processed.
-- =============================================================================

create table if not exists public.threads (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.local_listings(id) on delete cascade,
  buyer_id uuid not null references auth.users(id) on delete cascade,
  seller_id uuid not null references auth.users(id) on delete cascade,
  state text not null default 'open'
    check (state in ('open', 'handover arranged', 'completed', 'declined', 'expired', 'blocked')),
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (listing_id, buyer_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.threads(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  kind text not null default 'text' check (kind in ('text', 'offer', 'handover proposal', 'system')),
  body text not null default '',
  offer_cents integer check (offer_cents is null or offer_cents >= 0),
  -- Meaningful only when kind = 'offer'.
  offer_status text
    check (offer_status in ('pending', 'accepted', 'declined', 'withdrawn'))
    default 'pending',
  sent_at timestamptz not null default now(),
  read_at timestamptz,
  -- Made by the sender's app, so that sending again returns the first message.
  idempotency_key uuid
);

create table if not exists public.handovers (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.threads(id) on delete cascade,
  place_name text not null,
  place_suburb text not null,
  place_note text,
  at timestamptz not null,
  proposed_by uuid not null references auth.users(id) on delete cascade,
  state text not null default 'proposed'
    check (state in ('proposed', 'agreed', 'completed', 'missed', 'cancelled')),
  payment_method text check (payment_method is null or payment_method in ('cash', 'payid', 'bank transfer')),
  paid_cents integer check (paid_cents is null or paid_cents >= 0),
  completed_at timestamptz,
  seller_confirmed boolean not null default false,
  buyer_confirmed boolean not null default false,
  no_show_by uuid references auth.users(id) on delete set null,
  no_show_reported_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- The queue of emails about conversations. A trigger on messages fills it, and
-- only the service role can read it. See migration 20261223094000.
create table if not exists public.email_alerts (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null unique references public.messages(id) on delete cascade,
  thread_id uuid not null references public.threads(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'sending', 'sent', 'skipped', 'failed')),
  attempts integer not null default 0,
  due_at timestamptz not null,
  attempted_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.user_blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (blocker_id <> blocked_id),
  unique (blocker_id, blocked_id)
);

-- The outcome of an optional ID check. It never holds a name, a birth date, a
-- document number or an image. See migration 20261223092000.
create table if not exists public.identity_checks (
  user_id uuid primary key references auth.users(id) on delete cascade,
  provider text not null default 'stripe',
  provider_reference text not null check (provider_reference ~ '^[A-Za-z0-9_-]{1,255}$'),
  mode text not null check (mode in ('test', 'live')),
  status text not null default 'pending' check (status in ('pending', 'verified', 'failed')),
  failure_reason text check (failure_reason in (
    'declined', 'document_expired', 'document_unreadable', 'document_unsupported',
    'selfie_mismatch', 'under_18', 'other'
  )),
  consent_version text not null check (consent_version ~ '^[A-Za-z0-9._-]{1,40}$'),
  consented_at timestamptz not null default now(),
  decided_at timestamptz,
  constraint identity_checks_decision_check check (
    (status = 'failed') = (failure_reason is not null)
    and (status = 'pending') = (decided_at is null)
  )
);

-- A document that showed somebody to be under 18, because buying and selling is
-- for adults. This is separate from the check: a signed result counts even when
-- the person has removed or replaced that check, since both can be done while the
-- provider is still processing it. Only a later pass that matches the current
-- check in the same mode clears the finding.
create table if not exists public.under_18_findings (
  user_id uuid not null references auth.users(id) on delete cascade,
  mode text not null check (mode in ('test', 'live')),
  found_at timestamptz not null default now(),
  primary key (user_id, mode)
);

-- What an administrator decided about the reports on a listing. "Taken down"
-- leaves the listing 'withdrawn' and stops its garment being listed again. See
-- migration 20261223093000, whose functions only the service role may call.
create table if not exists public.listing_report_decisions (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.local_listings(id) on delete cascade,
  outcome text not null check (outcome in ('taken down', 'no action')),
  -- Null only once that administrator's account has been deleted.
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz not null default now()
);

create table if not exists public.listing_reports (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.local_listings(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reason text not null,
  created_at timestamptz not null default now(),
  -- A report is open until a decision covers it.
  decision_id uuid references public.listing_report_decisions(id) on delete set null
);

-- =============================================================================
-- Indexes
-- =============================================================================

create index if not exists idx_garments_user_id on public.garments(user_id);
create index if not exists idx_garments_category on public.garments(category);
create index if not exists idx_garments_brand on public.garments(brand);
create index if not exists idx_garments_status on public.garments(wardrobe_status);
create index if not exists idx_garments_last_worn_at on public.garments(last_worn_at desc);
create index if not exists idx_garments_created_at on public.garments(created_at desc);

create index if not exists idx_garment_sources_user_id on public.garment_sources(user_id);
create index if not exists idx_garment_sources_garment_id on public.garment_sources(garment_id);
create index if not exists idx_garment_drafts_user_id on public.garment_drafts(user_id);

create index if not exists idx_wear_events_user_id on public.wear_events(user_id);
create index if not exists idx_wear_events_garment_id on public.wear_events(garment_id);
create index if not exists idx_wear_events_worn_at on public.wear_events(worn_at desc);

create index if not exists idx_lookbook_entries_user_id on public.lookbook_entries(user_id);
create index if not exists lookbook_entries_wishlist_idx
  on public.lookbook_entries (user_id)
  where source_type = 'wishlist';
create index if not exists idx_outfits_user_id on public.outfits(user_id);
create index if not exists outfits_planned_for_idx
  on public.outfits (user_id, planned_for)
  where planned_for is not null;

create index if not exists idx_garment_colours_garment_id on public.garment_colours(garment_id);

create index if not exists local_listings_status_idx on public.local_listings (status);
create index if not exists local_listings_seller_idx on public.local_listings (seller_id);
create index if not exists local_listings_lat_lng_idx on public.local_listings (lat, lng);
create unique index if not exists local_listings_one_active_per_piece_idx
  on public.local_listings (piece_id)
  where status in ('live', 'reserved', 'handover arranged');
create index if not exists local_listings_photo_uris_idx
  on public.local_listings using gin (photo_uris);

create index if not exists threads_buyer_idx on public.threads (buyer_id);
create index if not exists threads_seller_idx on public.threads (seller_id);
create index if not exists messages_thread_idx on public.messages (thread_id, sent_at);
create index if not exists handovers_thread_idx on public.handovers (thread_id);
-- An agreed plan can have one suggested change beside it.
create unique index if not exists handovers_one_active_per_state_idx
  on public.handovers (thread_id, state)
  where state in ('proposed', 'agreed');
create unique index if not exists messages_idempotency_key_idx
  on public.messages (sender_id, idempotency_key)
  where idempotency_key is not null;
create index if not exists user_blocks_blocker_idx on public.user_blocks (blocker_id);
create index if not exists user_blocks_blocked_idx on public.user_blocks (blocked_id);
create index if not exists app_notifications_user_idx on public.app_notifications (user_id, created_at desc);
create index if not exists idx_garment_colours_colour_id on public.garment_colours(colour_id);
create index if not exists idx_colour_relationships_a on public.colour_relationships(colour_id_a);
create index if not exists idx_colour_relationships_b on public.colour_relationships(colour_id_b);

create index if not exists idx_style_rules_scope on public.style_rules(rule_scope);
create index if not exists idx_style_rules_user_id on public.style_rules(user_id);
create index if not exists idx_style_rules_subject on public.style_rules(subject_type, subject_value);

create index if not exists idx_trend_sources_publish_date on public.trend_sources(publish_date desc);
create index if not exists idx_trend_signals_type on public.trend_signals(trend_type);
create index if not exists idx_trend_signals_label on public.trend_signals(label);
create index if not exists idx_trend_signals_canonical_label on public.trend_signals(canonical_label);
create index if not exists idx_trend_signals_family on public.trend_signals(family, subfamily);
create index if not exists idx_trend_signals_house_attribution on public.trend_signals using gin(house_attribution);
create index if not exists idx_trend_signals_person_attribution on public.trend_signals using gin(person_attribution);
create index if not exists idx_trend_entities_signal_id on public.trend_entities(trend_signal_id);
create index if not exists idx_trend_entities_normalized_label on public.trend_entities(normalized_label);
create index if not exists idx_trend_signal_metrics_signal_date on public.trend_signal_metrics(trend_signal_id, metric_date desc);
create unique index if not exists trend_stories_headline_lower_uq on public.trend_stories (lower(headline));
create index if not exists idx_trend_stories_refreshed_at on public.trend_stories(refreshed_at desc);
create index if not exists idx_trend_stories_confidence on public.trend_stories(confidence_score desc nulls last);
create index if not exists idx_trend_stories_signal_ids on public.trend_stories using gin(signal_ids);
create index if not exists idx_trend_people_last_seen_at on public.trend_people(last_seen_at desc);
create index if not exists idx_user_trend_matches_user_id on public.user_trend_matches(user_id);
create index if not exists idx_user_trend_matches_story_id on public.user_trend_matches(story_id);
create index if not exists idx_weather_snapshots_user_id on public.weather_snapshots(user_id);
create index if not exists idx_user_entitlements_plan_tier on public.user_entitlements(plan_tier);
create index if not exists idx_avatar_profiles_user_id on public.avatar_profiles(user_id);
create index if not exists idx_avatar_measurement_sets_user_id on public.avatar_measurement_sets(user_id);
create index if not exists idx_avatar_measurement_sets_avatar_profile_id on public.avatar_measurement_sets(avatar_profile_id);
create index if not exists idx_garment_3d_assets_garment_id on public.garment_3d_assets(garment_id);
create index if not exists idx_processing_jobs_status on public.processing_jobs(status);

-- =============================================================================
-- Triggers
-- =============================================================================

drop trigger if exists trg_garments_set_updated_at on public.garments;
create trigger trg_garments_set_updated_at
before update on public.garments
for each row
execute function public.set_updated_at();

drop trigger if exists trg_processing_jobs_set_updated_at on public.processing_jobs;
create trigger trg_processing_jobs_set_updated_at
before update on public.processing_jobs
for each row
execute function public.set_updated_at();

drop trigger if exists trg_user_entitlements_set_updated_at on public.user_entitlements;
create trigger trg_user_entitlements_set_updated_at
before update on public.user_entitlements
for each row
execute function public.set_updated_at();

drop trigger if exists trg_avatar_profiles_set_updated_at on public.avatar_profiles;
create trigger trg_avatar_profiles_set_updated_at
before update on public.avatar_profiles
for each row
execute function public.set_updated_at();

drop trigger if exists trg_avatar_measurement_sets_set_updated_at on public.avatar_measurement_sets;
create trigger trg_avatar_measurement_sets_set_updated_at
before update on public.avatar_measurement_sets
for each row
execute function public.set_updated_at();

drop trigger if exists trg_garment_3d_assets_set_updated_at on public.garment_3d_assets;
create trigger trg_garment_3d_assets_set_updated_at
before update on public.garment_3d_assets
for each row
execute function public.set_updated_at();

drop trigger if exists trg_profiles_set_updated_at on public.profiles;
create trigger trg_profiles_set_updated_at
before update on public.profiles
for each row
execute function public.set_updated_at();

drop trigger if exists trg_local_listings_set_updated_at on public.local_listings;
create trigger trg_local_listings_set_updated_at
before update on public.local_listings
for each row
execute function public.set_updated_at();

-- See migration 20261223090000. PostgREST does not expose this schema.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Taken before any listing lock, and never while holding one.
create or replace function private.lock_piece(p_piece_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  select pg_advisory_xact_lock(hashtextextended('piece ' || p_piece_id::text, 0));
$$;

create or replace function private.check_local_listing()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- An update to null is the foreign key reacting to a deleted garment.
  if tg_op = 'INSERT'
     or (new.piece_id is distinct from old.piece_id and new.piece_id is not null)
     or new.seller_id is distinct from old.seller_id then
    if not exists (
      select 1 from public.garments g
      where g.id = new.piece_id and g.user_id = new.seller_id
    ) then
      raise exception 'forbidden';
    end if;
  end if;

  if tg_op = 'INSERT' and new.piece_id is not null then
    -- decide_listing_report() takes the same lock, so a new listing cannot slip
    -- past a removal that is under way.
    perform private.lock_piece(new.piece_id);
    if exists (
      select 1
      from public.listing_report_decisions d
      join public.local_listings l on l.id = d.listing_id
      where l.piece_id = new.piece_id and d.outcome = 'taken down'
    ) then
      raise exception 'forbidden' using detail = 'removed_after_report';
    end if;
  end if;

  if tg_op = 'INSERT'
     or new.photo_uris is distinct from old.photo_uris
     or new.seller_id is distinct from old.seller_id then
    if exists (
      select 1 from unnest(new.photo_uris) as photo(path)
      where photo.path is null
         or not starts_with(photo.path, new.seller_id::text || '/')
         or photo.path ~ '(^|/)\.{0,2}(/|$)'
    ) then
      raise exception 'invalid';
    end if;
  end if;

  if tg_op = 'INSERT' and new.status = 'live' then
    -- A date in the future would pin the listing to the top of "newest".
    new.listed_at := least(coalesce(new.listed_at, now()), now());

    -- The unique index settles a race. This gives the usual case a clear error.
    if exists (
      select 1 from public.local_listings l
      where l.piece_id = new.piece_id
        and l.status in ('live', 'reserved', 'handover arranged')
    ) then
      raise exception 'conflict';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function private.lock_piece(uuid), private.check_local_listing() from public, anon, authenticated;

drop trigger if exists trg_local_listings_check on public.local_listings;
create trigger trg_local_listings_check
before insert or update of piece_id, seller_id, photo_uris on public.local_listings
for each row execute function private.check_local_listing();

-- trg_garments_detach_listings, also in that migration, withdraws a listing
-- that is still on sale when its garment is deleted.

drop trigger if exists trg_handovers_set_updated_at on public.handovers;
create trigger trg_handovers_set_updated_at
before update on public.handovers
for each row
execute function public.set_updated_at();

drop trigger if exists trg_garments_price_change on public.garments;
create trigger trg_garments_price_change
after update of purchase_price, wear_count on public.garments
for each row
execute function public.handle_garment_price_change();

drop trigger if exists trg_wear_events_sync_stats_insert on public.wear_events;
create trigger trg_wear_events_sync_stats_insert
after insert on public.wear_events
for each row
execute function public.sync_garment_wear_stats_from_events();

drop trigger if exists trg_wear_events_sync_stats_update on public.wear_events;
create trigger trg_wear_events_sync_stats_update
after update on public.wear_events
for each row
execute function public.sync_garment_wear_stats_from_events();

drop trigger if exists trg_wear_events_sync_stats_delete on public.wear_events;
create trigger trg_wear_events_sync_stats_delete
after delete on public.wear_events
for each row
execute function public.sync_garment_wear_stats_from_events();

-- =============================================================================
-- Row Level Security
-- =============================================================================

alter table public.garments enable row level security;
alter table public.garment_sources enable row level security;
alter table public.garment_images enable row level security;
alter table public.garment_drafts enable row level security;
alter table public.wear_events enable row level security;
alter table public.lookbook_entries enable row level security;
alter table public.lookbook_items enable row level security;
alter table public.outfits enable row level security;
alter table public.outfit_items enable row level security;
alter table public.garment_colours enable row level security;
alter table public.user_trend_matches enable row level security;
alter table public.weather_snapshots enable row level security;
alter table public.user_entitlements enable row level security;
alter table public.occasion_profiles enable row level security;
alter table public.avatar_profiles enable row level security;
alter table public.avatar_measurement_sets enable row level security;
alter table public.garment_3d_assets enable row level security;
alter table public.processing_jobs enable row level security;
alter table public.trend_follows enable row level security;
alter table public.billing_webhook_events enable row level security;
alter table public.apple_transaction_events enable row level security;
alter table public.profiles enable row level security;
alter table public.local_listings enable row level security;
alter table public.threads enable row level security;
alter table public.messages enable row level security;
alter table public.handovers enable row level security;
alter table public.user_blocks enable row level security;
alter table public.listing_reports enable row level security;
alter table public.listing_report_decisions enable row level security;
alter table public.app_notifications enable row level security;

alter table public.colours enable row level security;
alter table public.colour_relationships enable row level security;
alter table public.style_rules enable row level security;
alter table public.trend_sources enable row level security;
alter table public.trend_signals enable row level security;
alter table public.trend_signal_sources enable row level security;
alter table public.trend_colours enable row level security;
alter table public.trend_entities enable row level security;
alter table public.trend_signal_metrics enable row level security;
alter table public.trend_stories enable row level security;
alter table public.trend_people enable row level security;
alter table public.trend_ingestion_jobs enable row level security;

-- User-owned table policies

create policy garments_select_own on public.garments
for select using (auth.uid() = user_id);

create policy garments_insert_own on public.garments
for insert with check (auth.uid() = user_id);

create policy garments_update_own on public.garments
for update using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy garments_delete_own on public.garments
for delete using (auth.uid() = user_id);

create policy garment_sources_select_own on public.garment_sources
for select using (auth.uid() = user_id);

create policy garment_sources_insert_own on public.garment_sources
for insert with check (auth.uid() = user_id);

create policy garment_sources_update_own on public.garment_sources
for update using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy garment_sources_delete_own on public.garment_sources
for delete using (auth.uid() = user_id);

create policy garment_images_select_own on public.garment_images
for select using (
  exists (
    select 1 from public.garments g
    where g.id = garment_images.garment_id
      and g.user_id = auth.uid()
  )
);

create policy garment_images_insert_own on public.garment_images
for insert with check (
  exists (
    select 1 from public.garments g
    where g.id = garment_images.garment_id
      and g.user_id = auth.uid()
  )
);

create policy garment_images_update_own on public.garment_images
for update using (
  exists (
    select 1 from public.garments g
    where g.id = garment_images.garment_id
      and g.user_id = auth.uid()
  )
)
with check (
  exists (
    select 1 from public.garments g
    where g.id = garment_images.garment_id
      and g.user_id = auth.uid()
  )
);

create policy garment_images_delete_own on public.garment_images
for delete using (
  exists (
    select 1 from public.garments g
    where g.id = garment_images.garment_id
      and g.user_id = auth.uid()
  )
);

create policy garment_drafts_select_own on public.garment_drafts
for select using (auth.uid() = user_id);

create policy garment_drafts_insert_own on public.garment_drafts
for insert with check (auth.uid() = user_id);

create policy garment_drafts_update_own on public.garment_drafts
for update using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy garment_drafts_delete_own on public.garment_drafts
for delete using (auth.uid() = user_id);

create policy wear_events_select_own on public.wear_events
for select using (auth.uid() = user_id);

create policy wear_events_insert_own on public.wear_events
for insert with check (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.garments g
    where g.id = wear_events.garment_id and g.user_id = (select auth.uid())
  )
);

create policy wear_events_update_own on public.wear_events
for update using ((select auth.uid()) = user_id)
with check (
  (select auth.uid()) = user_id
  and exists (
    select 1 from public.garments g
    where g.id = wear_events.garment_id and g.user_id = (select auth.uid())
  )
);

create policy wear_events_delete_own on public.wear_events
for delete using (auth.uid() = user_id);

create policy user_entitlements_select_own on public.user_entitlements
for select using (auth.uid() = user_id);

-- Entitlements are billing authority. Client users may read their own row,
-- but only trusted server-side billing/webhook code may write it.

create policy trend_follows_select_own on public.trend_follows
for select using (auth.uid() = user_id);

create policy trend_follows_insert_own on public.trend_follows
for insert with check (auth.uid() = user_id);

create policy trend_follows_delete_own on public.trend_follows
for delete using (auth.uid() = user_id);

create policy lookbook_entries_select_own on public.lookbook_entries
for select using (auth.uid() = user_id);

create policy lookbook_entries_insert_own on public.lookbook_entries
for insert with check (auth.uid() = user_id);

create policy lookbook_entries_update_own on public.lookbook_entries
for update using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy lookbook_entries_delete_own on public.lookbook_entries
for delete using (auth.uid() = user_id);

create policy lookbook_items_select_own on public.lookbook_items
for select using (
  exists (
    select 1 from public.lookbook_entries le
    where le.id = lookbook_items.lookbook_entry_id
      and le.user_id = auth.uid()
  )
);

create policy lookbook_items_insert_own on public.lookbook_items
for insert with check (
  exists (
    select 1 from public.lookbook_entries le
    where le.id = lookbook_items.lookbook_entry_id
      and le.user_id = auth.uid()
  )
);

create policy lookbook_items_update_own on public.lookbook_items
for update using (
  exists (
    select 1 from public.lookbook_entries le
    where le.id = lookbook_items.lookbook_entry_id
      and le.user_id = auth.uid()
  )
)
with check (
  exists (
    select 1 from public.lookbook_entries le
    where le.id = lookbook_items.lookbook_entry_id
      and le.user_id = auth.uid()
  )
);

create policy lookbook_items_delete_own on public.lookbook_items
for delete using (
  exists (
    select 1 from public.lookbook_entries le
    where le.id = lookbook_items.lookbook_entry_id
      and le.user_id = auth.uid()
  )
);

create policy outfits_select_own on public.outfits
for select using (auth.uid() = user_id);

create policy outfits_insert_own on public.outfits
for insert with check (auth.uid() = user_id);

create policy outfits_update_own on public.outfits
for update using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy outfits_delete_own on public.outfits
for delete using (auth.uid() = user_id);

create policy outfit_items_select_own on public.outfit_items
for select using (
  exists (
    select 1 from public.outfits o
    where o.id = outfit_items.outfit_id
      and o.user_id = auth.uid()
  )
);

create policy outfit_items_insert_own on public.outfit_items
for insert with check (
  exists (
    select 1 from public.outfits o
    where o.id = outfit_items.outfit_id
      and o.user_id = auth.uid()
  )
);

create policy outfit_items_update_own on public.outfit_items
for update using (
  exists (
    select 1 from public.outfits o
    where o.id = outfit_items.outfit_id
      and o.user_id = auth.uid()
  )
)
with check (
  exists (
    select 1 from public.outfits o
    where o.id = outfit_items.outfit_id
      and o.user_id = auth.uid()
  )
);

create policy outfit_items_delete_own on public.outfit_items
for delete using (
  exists (
    select 1 from public.outfits o
    where o.id = outfit_items.outfit_id
      and o.user_id = auth.uid()
  )
);

create policy garment_colours_select_own on public.garment_colours
for select using (
  exists (
    select 1 from public.garments g
    where g.id = garment_colours.garment_id
      and g.user_id = auth.uid()
  )
);

create policy garment_colours_insert_own on public.garment_colours
for insert with check (
  exists (
    select 1 from public.garments g
    where g.id = garment_colours.garment_id
      and g.user_id = auth.uid()
  )
);

create policy garment_colours_update_own on public.garment_colours
for update using (
  exists (
    select 1 from public.garments g
    where g.id = garment_colours.garment_id
      and g.user_id = auth.uid()
  )
)
with check (
  exists (
    select 1 from public.garments g
    where g.id = garment_colours.garment_id
      and g.user_id = auth.uid()
  )
);

create policy garment_colours_delete_own on public.garment_colours
for delete using (
  exists (
    select 1 from public.garments g
    where g.id = garment_colours.garment_id
      and g.user_id = auth.uid()
  )
);

create policy user_trend_matches_select_own on public.user_trend_matches
for select using (auth.uid() = user_id);

create policy user_trend_matches_insert_own on public.user_trend_matches
for insert with check (auth.uid() = user_id);

create policy user_trend_matches_update_own on public.user_trend_matches
for update using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy user_trend_matches_delete_own on public.user_trend_matches
for delete using (auth.uid() = user_id);

create policy weather_snapshots_select_own on public.weather_snapshots
for select using (auth.uid() = user_id or user_id is null);

create policy weather_snapshots_insert_own on public.weather_snapshots
for insert with check (auth.uid() = user_id);

create policy weather_snapshots_update_own on public.weather_snapshots
for update using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy weather_snapshots_delete_own on public.weather_snapshots
for delete using (auth.uid() = user_id);

create policy occasion_profiles_select_own on public.occasion_profiles
for select using (auth.uid() = user_id or user_id is null);

create policy occasion_profiles_insert_own on public.occasion_profiles
for insert with check (auth.uid() = user_id);

create policy occasion_profiles_update_own on public.occasion_profiles
for update using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy occasion_profiles_delete_own on public.occasion_profiles
for delete using (auth.uid() = user_id);

create policy avatar_profiles_select_own on public.avatar_profiles
for select using (auth.uid() = user_id);

create policy avatar_profiles_insert_own on public.avatar_profiles
for insert with check (auth.uid() = user_id);

create policy avatar_profiles_update_own on public.avatar_profiles
for update using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy avatar_profiles_delete_own on public.avatar_profiles
for delete using (auth.uid() = user_id);

create policy avatar_measurement_sets_select_own on public.avatar_measurement_sets
for select using (auth.uid() = user_id);

create policy avatar_measurement_sets_insert_own on public.avatar_measurement_sets
for insert with check (auth.uid() = user_id);

create policy avatar_measurement_sets_update_own on public.avatar_measurement_sets
for update using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy avatar_measurement_sets_delete_own on public.avatar_measurement_sets
for delete using (auth.uid() = user_id);

create policy garment_3d_assets_select_own on public.garment_3d_assets
for select using (
  exists (
    select 1 from public.garments g
    where g.id = garment_3d_assets.garment_id
      and g.user_id = auth.uid()
  )
);

create policy garment_3d_assets_insert_own on public.garment_3d_assets
for insert with check (
  exists (
    select 1 from public.garments g
    where g.id = garment_3d_assets.garment_id
      and g.user_id = auth.uid()
  )
);

create policy garment_3d_assets_update_own on public.garment_3d_assets
for update using (
  exists (
    select 1 from public.garments g
    where g.id = garment_3d_assets.garment_id
      and g.user_id = auth.uid()
  )
)
with check (
  exists (
    select 1 from public.garments g
    where g.id = garment_3d_assets.garment_id
      and g.user_id = auth.uid()
  )
);

create policy garment_3d_assets_delete_own on public.garment_3d_assets
for delete using (
  exists (
    select 1 from public.garments g
    where g.id = garment_3d_assets.garment_id
      and g.user_id = auth.uid()
  )
);

create policy processing_jobs_select_own on public.processing_jobs
for select using (auth.uid() = user_id);

-- Processing jobs are worker-owned. The client may read its own progress,
-- while trusted server-side code creates and updates jobs.

-- Global readable tables; writes should be service-side only.

create policy colours_read_all on public.colours
for select using (true);

create policy colour_relationships_read_all on public.colour_relationships
for select using (true);

create policy style_rules_read_global_or_own on public.style_rules
for select using (
  public.is_global_rule(rule_scope) or user_id = auth.uid()
);

create policy style_rules_insert_user_only on public.style_rules
for insert with check (
  (rule_scope = 'user' and user_id = auth.uid())
);

create policy style_rules_update_global_or_own on public.style_rules
for update using (
  (rule_scope = 'user' and user_id = auth.uid())
)
with check (
  (rule_scope = 'user' and user_id = auth.uid())
);

create policy style_rules_delete_own on public.style_rules
for delete using (
  rule_scope = 'user' and user_id = auth.uid()
);

create policy trend_sources_read_all on public.trend_sources
for select using (true);

create policy trend_signals_read_all on public.trend_signals
for select using (true);

create policy trend_signal_sources_read_all on public.trend_signal_sources
for select using (true);

create policy trend_colours_read_all on public.trend_colours
for select using (true);

create policy trend_entities_read_all on public.trend_entities
for select using (true);

create policy trend_signal_metrics_read_all on public.trend_signal_metrics
for select using (true);

create policy trend_stories_read_all on public.trend_stories
for select using (true);

create policy trend_people_read_all on public.trend_people
for select using (true);

create policy trend_ingestion_jobs_no_public_access on public.trend_ingestion_jobs
for select using (false);

create policy profiles_select_own on public.profiles
for select using (auth.uid() = user_id);

create policy profiles_insert_own on public.profiles
for insert with check (auth.uid() = user_id);

create policy profiles_update_own on public.profiles
for update using (auth.uid() = user_id);

-- Policies use these helpers, and a user cannot call them directly, so nobody
-- can ask whether another person has blocked them.
create or replace function private.users_blocked(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_blocks b
    where (b.blocker_id = p_a and b.blocked_id = p_b)
       or (b.blocker_id = p_b and b.blocked_id = p_a)
  );
$$;

create or replace function private.viewer_is_blocked(p_other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.users_blocked(auth.uid(), p_other);
$$;

revoke all on function private.users_blocked(uuid, uuid), private.viewer_is_blocked(uuid)
  from public, anon, authenticated;
grant execute on function private.viewer_is_blocked(uuid) to authenticated;

create policy local_listings_select_live_or_own on public.local_listings
for select to authenticated using (
  seller_id = (select auth.uid())
  or (
    (
      status = 'live'
      or exists (
        select 1 from public.threads t
        where t.listing_id = local_listings.id
          and t.seller_id = local_listings.seller_id
          and t.buyer_id = (select auth.uid())
      )
    )
    and not private.viewer_is_blocked(seller_id)
  )
);

create policy local_listings_insert_own on public.local_listings
for insert to authenticated with check (
  seller_id = (select auth.uid()) and status in ('draft', 'live')
);

create policy local_listings_update_own on public.local_listings
for update to authenticated
using (seller_id = (select auth.uid()) and status in ('draft', 'live'))
with check (seller_id = (select auth.uid()) and status in ('draft', 'live'));

create policy local_listings_delete_own on public.local_listings
for delete to authenticated using (seller_id = (select auth.uid()) and status = 'draft');

create policy threads_select_participant on public.threads
for select using (auth.uid() = buyer_id or auth.uid() = seller_id);

create policy messages_select_participant on public.messages
for select using (
  exists (
    select 1 from public.threads t
    where t.id = messages.thread_id
      and (t.buyer_id = auth.uid() or t.seller_id = auth.uid())
  )
);

create policy handovers_select_participant on public.handovers
for select using (
  exists (
    select 1 from public.threads t
    where t.id = handovers.thread_id
      and (t.buyer_id = auth.uid() or t.seller_id = auth.uid())
  )
);

create policy user_blocks_select_own on public.user_blocks
for select using (auth.uid() = blocker_id);

-- Column privileges cannot subtract from a table privilege, so the table
-- privilege goes and every readable column is listed. A column added later
-- needs its own grant, and "select *" fails for API roles by design. The
-- coordinates are never readable. get_listing_private_details() gives the
-- agreed price, sold price and wear count to the people entitled to them.
revoke all on table public.local_listings from anon, authenticated;

grant select (
  id, piece_id, seller_id, status, ask_cents, currency, negotiable,
  title, brand, condition, description, category, subcategory, photo_uris, show_wear_count,
  size, suburb, views, saves, listed_at, reserved_for_thread_id, sold_at, blocked_reason, photos_required, created_at, updated_at
) on public.local_listings to authenticated;

grant insert (
  id, piece_id, seller_id, status, ask_cents, currency, negotiable, title, brand, condition,
  description, category, subcategory, photo_uris, show_wear_count, wear_count_at_listing,
  size, suburb, lat, lng, listed_at, blocked_reason, photos_required
) on public.local_listings to authenticated;

grant update (
  ask_cents, negotiable, title, brand, condition, description, photo_uris, show_wear_count, size
) on public.local_listings to authenticated;

grant delete on public.local_listings to authenticated;

-- Select stays with authenticated, because Realtime checks it for each
-- subscriber before it sends a new message.
revoke all on table public.threads, public.messages, public.handovers, public.user_blocks
  from anon, authenticated;
grant select on table public.threads, public.messages, public.handovers, public.user_blocks
  to authenticated;

create policy listing_reports_insert_own on public.listing_reports
for insert with check (auth.uid() = reporter_id);

create policy listing_reports_select_own on public.listing_reports
for select using (auth.uid() = reporter_id);

-- Column privileges keep decision_id out of reach, so a person can neither
-- close their own report nor learn what was decided. The date is set here too.
revoke all on table public.listing_reports from public, anon, authenticated;
grant select (id, listing_id, reporter_id, reason, created_at)
  on public.listing_reports to authenticated;
grant insert (listing_id, reporter_id, reason) on public.listing_reports to authenticated;

-- No policy, so nobody but the service role can read who decided what.
revoke all on table public.listing_report_decisions from public, anon, authenticated;

create policy app_notifications_select_own on public.app_notifications
for select using (auth.uid() = user_id);

create policy app_notifications_update_own on public.app_notifications
for update using (auth.uid() = user_id);

-- =============================================================================
-- Seed global style rules
-- =============================================================================

insert into public.style_rules (
  rule_type, subject_type, subject_value, predicate, object_type, object_value, weight, rule_scope, explanation
) values
  ('colour_pairing', 'colour_family', 'beige', 'pairs_with', 'colour_family', 'navy', 0.95, 'global', 'Beige and navy create a polished neutral contrast often suitable for workwear.'),
  ('occasion_fit', 'category', 'white shirt', 'appropriate_for', 'occasion', 'business_casual', 0.95, 'global', 'A white shirt is a strong business-casual base layer.'),
  ('weather_fit', 'category', 'sandals', 'avoid_with', 'weather', 'cold_rain', 0.99, 'global', 'Sandals are generally a poor choice in cold rainy weather.'),
  ('layering', 'category', 'knitwear', 'layerable_with', 'category', 'coat', 0.90, 'global', 'Knitwear often layers well with coats in cooler weather.'),
  ('silhouette', 'category', 'wide_leg_trousers', 'pairs_with', 'category', 'fitted_top', 0.85, 'global', 'Wide-leg trousers usually balance well with a more fitted top.');

-- =============================================================================
-- Storage buckets (optional for Supabase SQL migrations)
-- Requires service role / elevated privileges when executed in Supabase.
-- Uncomment if you want bucket creation in migration form.
-- =============================================================================
--
-- insert into storage.buckets (id, name, public)
-- values
--   ('garment-originals', 'garment-originals', false),
--   ('garment-cutouts', 'garment-cutouts', false),
--   ('lookbook-images', 'lookbook-images', false),
--   ('receipt-uploads', 'receipt-uploads', false),
--   ('avatar-photos', 'avatar-photos', false),
--   ('garment-3d-assets', 'garment-3d-assets', false),
--   ('source-thumbnails', 'source-thumbnails', false)
-- on conflict (id) do nothing;

-- No policy, so only the service role can use the email queue.
alter table public.email_alerts enable row level security;
revoke all on table public.email_alerts from public, anon, authenticated;

alter table public.identity_checks enable row level security;

drop policy if exists identity_checks_select_own on public.identity_checks;
create policy identity_checks_select_own on public.identity_checks
for select to authenticated using (user_id = (select auth.uid()));

revoke all on table public.identity_checks from anon, authenticated;
grant select on table public.identity_checks to authenticated;

alter table public.under_18_findings enable row level security;

drop policy if exists under_18_findings_select_own on public.under_18_findings;
create policy under_18_findings_select_own on public.under_18_findings
for select to authenticated using (user_id = (select auth.uid()));

revoke all on table public.under_18_findings from anon, authenticated;
grant select on table public.under_18_findings to authenticated;

-- App chrome count query. auth.uid() keeps the result scoped to the signed-in user.
create or replace function public.get_sidebar_counts()
returns table (
  wardrobe bigint,
  looks bigint,
  wishlist bigint,
  let_go bigint,
  handovers bigint
)
language sql
stable
set search_path = public
as $$
  select
    (select count(*) from public.garments
      where user_id = auth.uid() and archived_at is null and deleted_at is null),
    (select count(*) from public.outfits
      where user_id = auth.uid()),
    (select count(*) from public.lookbook_entries
      where user_id = auth.uid()
        and source_type = 'wishlist'
        and bought_garment_id is null),
    (select count(*) from public.garments
      where user_id = auth.uid()
        and archived_at is null
        and deleted_at is null
        and let_go_reason is not null),
    (select count(*) from public.threads
      where buyer_id = auth.uid() or seller_id = auth.uid());
$$;

grant execute on function public.get_sidebar_counts() to authenticated;

commit;
