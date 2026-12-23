import OpenAI from "openai";
import { createHash } from "node:crypto";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { getRequiredUser } from "@/lib/auth";
import { listWardrobeGarments } from "@/lib/domain/wardrobe/service";
import { getAccountProfile } from "@/lib/domain/account/service";
import type { ServiceContext } from "@/lib/domain/service-context";
import { computeUserTrendMatches } from "./matching";
import {
  trendSignalSchema,
  trendColourSchema,
  trendSourceSchema,
  trendEntitySchema,
  trendSignalMetricSchema,
  userTrendMatchSchema,
  trendStorySchema,
  type TrendSignalWithColour,
  type UserTrendMatch,
  type TrendStory
} from "./index";
import { z } from "zod";
import type { TablesInsert } from "@/types/database";
import { getServerEnv } from "@/lib/env";
import { chunkIds } from "./query-chunks";
import { logger } from "@/lib/observability/logger";

type UserTrendMatchInsert = TablesInsert<"user_trend_matches">;

const STALENESS_MS = 24 * 60 * 60 * 1000;

function isMissingRelationError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const maybeError = error as { code?: string; message?: string };
  return (
    maybeError.code === "PGRST205" ||
    maybeError.code === "42P01" ||
    maybeError.message?.includes("Could not find the table") === true ||
    maybeError.message?.includes("relation \"public.trend_stories\" does not exist") === true
  );
}

function buildGarmentEmbeddingText(garment: {
  title?: string | null;
  category?: string | null;
  subcategory?: string | null;
  material?: string | null;
  fit?: string | null;
  primary_colour_family?: string | null;
}): string {
  return [garment.title, garment.category, garment.subcategory, garment.material, garment.fit, garment.primary_colour_family]
    .filter(Boolean)
    .join(" ");
}

// In-memory cache of semantic upgrades, keyed by userId + a fingerprint of the
// garment set that produced them. Skips a fresh OpenAI embeddings call (and the
// downstream match_trend_signals RPC) when a user's wardrobe hasn't changed
// since it was last computed. Same per-process, resets-on-cold-start convention
// as suggestionEmbeddingCache in lib/domain/style-rules/semantic-matching.ts.
const semanticUpgradeCache = new Map<string, Promise<UserTrendMatch[]>>();

/** When matching by meaning may next be tried, for a wardrobe it has just failed for. */
const semanticRetryAt = new Map<string, number>();
const SEMANTIC_RETRY_DELAY_MS = 5 * 60 * 1000;
const EMBEDDING_TIMEOUT_MS = 8_000;
const SIGNAL_MATCH_CONCURRENCY = 6;

function computeGarmentFingerprint(
  garments: Array<{ id?: string; updated_at?: string | null }>
): string {
  const parts = garments
    .map((g) => `${g.id ?? ""}:${g.updated_at ?? ""}`)
    .sort();
  return createHash("sha256").update(parts.join("|")).digest("hex");
}

// Compatible relationship types — excludes contrast/clash types like high_contrast, warm_cool_balance
const COMPATIBLE_RELATIONSHIP_TYPES = [
  "complementary",
  "analogous",
  "split_complementary",
  "tonal",
  "neutral_pairing"
];

export async function getTrendSignals(): Promise<TrendSignalWithColour[]> {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("trend_signals")
    .select(
      "id,trend_type,label,canonical_label,vertical,family,subfamily,micro_signal,normalized_attributes_json,season,year,region,source_count,authority_score,recency_score,confidence_score,trend_status,trend_confidence,score_30d_delta,first_seen_at,last_seen_at,created_at"
    )
    .order("last_seen_at", { ascending: false });

  if (error) throw new Error(error.message);

  const signals = z.array(trendSignalSchema).parse(data ?? []);

  const colourSignalIds = signals
    .filter((s) => s.trend_type === "colour")
    .map((s) => s.id as string);

  const colourById = new Map<string, z.infer<typeof trendColourSchema>>();
  const sourcesBySignalId = new Map<string, z.infer<typeof trendSourceSchema>[]>();
  const entitiesBySignalId = new Map<string, z.infer<typeof trendEntitySchema>[]>();
  const metricsBySignalId = new Map<string, z.infer<typeof trendSignalMetricSchema>[]>();

  if (colourSignalIds.length > 0) {
    const colourResults = await Promise.all(
      chunkIds(colourSignalIds).map(async (ids) => {
        const { data, error: colourError } = await supabase
          .from("trend_colours")
          .select(
            "id,trend_signal_id,colour_id,source_name,source_label,source_url,canonical_hex,canonical_rgb,canonical_lab,canonical_lch,family,undertone,saturation_band,lightness_band,importance_score,observed_at,created_at"
          )
          .in("trend_signal_id", ids);

        if (colourError) throw new Error(colourError.message);
        return data ?? [];
      })
    );

    for (const c of z.array(trendColourSchema).parse(colourResults.flat())) {
      colourById.set(c.trend_signal_id, c);
    }
  }

  const signalIds = signals.map((signal) => signal.id as string).filter(Boolean);

  if (signalIds.length > 0) {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 30);

    const sourceResults = await Promise.all(
      chunkIds(signalIds).map(async (ids) => {
        const { data, error: sourceError } = await supabase
          .from("trend_signal_sources")
          .select(
            "trend_signal_id, trend_source:trend_sources(id,source_name,source_type,source_url,title,publish_date,author,region,season,raw_text_excerpt,ingestion_timestamp)"
          )
          .in("trend_signal_id", ids);

        if (sourceError) throw new Error(sourceError.message);
        return (data ?? []) as Array<{ trend_signal_id: string; trend_source: unknown }>;
      })
    );
    const sourceLinks = sourceResults.flat();

    for (const row of sourceLinks) {
      const parsedSource = trendSourceSchema.safeParse(row.trend_source);
      if (!parsedSource.success) {
        continue;
      }

      const existingSources = sourcesBySignalId.get(row.trend_signal_id) ?? [];
      existingSources.push(parsedSource.data);
      sourcesBySignalId.set(row.trend_signal_id, existingSources);
    }

    const entityResults = await Promise.all(
      chunkIds(signalIds).map(async (ids) => {
        const { data, error: entityError } = await supabase
          .from("trend_entities")
          .select(
            "id,trend_signal_id,entity_type,label,normalized_label,brand,source_count,first_seen_at,last_seen_at,metadata_json,created_at"
          )
          .in("trend_signal_id", ids)
          .order("source_count", { ascending: false });

        if (entityError) throw new Error(entityError.message);
        return data ?? [];
      })
    );

    for (const entity of z.array(trendEntitySchema).parse(entityResults.flat())) {
      const existingEntities = entitiesBySignalId.get(entity.trend_signal_id) ?? [];
      existingEntities.push(entity);
      entitiesBySignalId.set(entity.trend_signal_id, existingEntities);
    }

    const metricResults = await Promise.all(
      chunkIds(signalIds).map(async (ids) => {
        const { data, error: metricError } = await supabase
          .from("trend_signal_metrics")
          .select(
            "id,trend_signal_id,metric_date,search_interest,search_velocity,editorial_mentions,editorial_source_count,commerce_signal,retailer_count,resale_signal,runway_signal,entity_count,composite_score,confidence,status,created_at"
          )
          .in("trend_signal_id", ids)
          .gte("metric_date", cutoff.toISOString().slice(0, 10))
          .order("metric_date", { ascending: true });

        if (metricError) throw new Error(metricError.message);
        return data ?? [];
      })
    );

    for (const metric of z.array(trendSignalMetricSchema).parse(metricResults.flat())) {
      const existingMetrics = metricsBySignalId.get(metric.trend_signal_id) ?? [];
      existingMetrics.push(metric);
      metricsBySignalId.set(metric.trend_signal_id, existingMetrics);
    }
  }

  return signals.map((s) => ({
    ...s,
    trend_colour: colourById.get(s.id as string) ?? null,
    entities: (entitiesBySignalId.get(s.id as string) ?? []).slice(0, 4),
    metrics_30d: metricsBySignalId.get(s.id as string) ?? [],
    latest_metric: (() => {
      const metrics = metricsBySignalId.get(s.id as string) ?? [];
      return metrics.at(-1) ?? null;
    })(),
    sources: (sourcesBySignalId.get(s.id as string) ?? [])
      .sort((left, right) => {
        const leftTime = left.publish_date ? new Date(left.publish_date).getTime() : 0;
        const rightTime = right.publish_date ? new Date(right.publish_date).getTime() : 0;
        return rightTime - leftTime;
      })
      .slice(0, 3)
  }));
}

async function getCompatibleColourFamilies(
  supabase: Awaited<ReturnType<typeof createClient>>
): Promise<Map<string, Set<string>>> {
  const { data: colours } = await supabase.from("colours").select("id,family");

  const { data: relationships } = await supabase
    .from("colour_relationships")
    .select("colour_id_a,colour_id_b,relationship_type")
    .in("relationship_type", COMPATIBLE_RELATIONSHIP_TYPES);

  const colourFamilyById = new Map<string, string>();
  for (const c of (colours ?? []) as { id: string; family: string }[]) {
    colourFamilyById.set(c.id, c.family);
  }

  const compatible = new Map<string, Set<string>>();
  for (const rel of (relationships ?? []) as { colour_id_a: string; colour_id_b: string }[]) {
    const familyA = colourFamilyById.get(rel.colour_id_a);
    const familyB = colourFamilyById.get(rel.colour_id_b);
    if (!familyA || !familyB) continue;

    if (!compatible.has(familyA)) compatible.set(familyA, new Set());
    if (!compatible.has(familyB)) compatible.set(familyB, new Set());
    compatible.get(familyA)!.add(familyB);
    compatible.get(familyB)!.add(familyA);
  }

  return compatible;
}

/**
 * Resolves to null when matching by meaning is unavailable, because the basic matches are still
 * worth showing without it.
 */
async function getSemanticUpgrades(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  garments: Array<{ id?: string; updated_at?: string | null; title?: string | null; category?: string | null; subcategory?: string | null; material?: string | null; fit?: string | null; primary_colour_family?: string | null }>,
  existingMatches: UserTrendMatch[]
): Promise<UserTrendMatch[] | null> {
  // Only upgrade signals currently classified as missing_piece
  const missingPieceSignalIds = new Set(
    existingMatches
      .filter((m) => m.match_type === "missing_piece")
      .map((m) => m.trend_signal_id)
  );

  if (missingPieceSignalIds.size === 0) return [];

  const cacheKey = `${userId}:${computeGarmentFingerprint(garments)}:${[...missingPieceSignalIds].sort().join(",")}`;
  const cached = semanticUpgradeCache.get(cacheKey);
  if (!cached && Date.now() < (semanticRetryAt.get(cacheKey) ?? 0)) return null;

  const pending =
    cached ?? computeSemanticUpgrades(supabase, garments, missingPieceSignalIds, existingMatches);
  semanticUpgradeCache.set(cacheKey, pending);
  try {
    const upgrades = await pending;
    semanticRetryAt.delete(cacheKey);
    return upgrades;
  } catch (error) {
    semanticUpgradeCache.delete(cacheKey);
    semanticRetryAt.set(cacheKey, Date.now() + SEMANTIC_RETRY_DELAY_MS);
    logger.error("trend_semantic_matching_failed", describeFailure(error), { userId });
    return null;
  }
}

/** Leaves out the message, because OpenAI repeats part of the key in it. */
function describeFailure(error: unknown) {
  const { name, status, code } = error as { name?: string; status?: number; code?: string | null };
  return { name, status, code };
}

type SimilarSignal = { id: string; similarity: number };

async function findSimilarSignals(
  supabase: Awaited<ReturnType<typeof createClient>>,
  embedding: number[]
): Promise<SimilarSignal[]> {
  const { data, error } = await (supabase as unknown as {
    rpc: (fn: string, args: Record<string, unknown>) => Promise<{
      data: SimilarSignal[] | null;
      error: { code?: string } | null;
    }>;
  }).rpc("match_trend_signals", {
    query_embedding: embedding,
    match_threshold: 0.6,
    match_count: 10
  });

  if (error) throw Object.assign(new Error("Trend signals could not be matched."), { code: error.code });
  return data ?? [];
}

async function computeSemanticUpgrades(
  supabase: Awaited<ReturnType<typeof createClient>>,
  garments: Array<{ id?: string; updated_at?: string | null; title?: string | null; category?: string | null; subcategory?: string | null; material?: string | null; fit?: string | null; primary_colour_family?: string | null }>,
  missingPieceSignalIds: Set<string>,
  existingMatches: UserTrendMatch[]
): Promise<UserTrendMatch[]> {
  const env = getServerEnv();
  const client = new OpenAI({
    apiKey: env.OPENAI_API_KEY,
    timeout: EMBEDDING_TIMEOUT_MS,
    maxRetries: 0
  });

  // Batch-embed all garments in one call
  const garmentTexts = garments.map(buildGarmentEmbeddingText);
  if (garmentTexts.length === 0) return [];
  const response = await client.embeddings.create({
    model: "text-embedding-3-small",
    input: garmentTexts
  });
  const garmentEmbeddings = response.data.map((d) => d.embedding);

  const upgrades: UserTrendMatch[] = [];

  for (let i = 0; i < garmentEmbeddings.length; i += SIGNAL_MATCH_CONCURRENCY) {
    const batch = garmentEmbeddings.slice(i, i + SIGNAL_MATCH_CONCURRENCY);
    const results = await Promise.all(batch.map((embedding) => findSimilarSignals(supabase, embedding)));

    for (const match of results.flat()) {
      if (!missingPieceSignalIds.has(match.id)) continue;

      const sim = match.similarity;
      if (sim < 0.6) continue;

      const matchType: UserTrendMatch["match_type"] = sim >= 0.75 ? "exact_match" : "adjacent_match";
      const score = sim >= 0.75 ? sim * 0.9 : sim * 0.8;

      upgrades.push({
        user_id: existingMatches[0]?.user_id ?? "",
        trend_signal_id: match.id,
        match_type: matchType,
        score: Math.round(score * 100) / 100,
        reasoning_json: { similarity: sim, method: "semantic" }
      });
    }
  }

  return upgrades;
}

function mergeMatches(base: UserTrendMatch[], upgrades: UserTrendMatch[]): UserTrendMatch[] {
  const byKey = new Map<string, UserTrendMatch>();

  for (const m of base) {
    byKey.set(m.trend_signal_id, m);
  }

  for (const u of upgrades) {
    const existing = byKey.get(u.trend_signal_id);
    // Higher score wins
    if (!existing || u.score > existing.score) {
      byKey.set(u.trend_signal_id, u);
    }
  }

  return Array.from(byKey.values());
}

export async function getUserTrendMatches(
  userId: string,
  ctx?: ServiceContext,
  user?: User
): Promise<UserTrendMatch[]> {
  const supabase = ctx ? ctx.supabase : await createClient();

  // Staleness gate: max(created_at) across user's existing matches
  const { data: latestMatch } = await supabase
    .from("user_trend_matches")
    .select("created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const computedAt = (latestMatch as { created_at: string } | null)?.created_at;

  if (computedAt && Date.now() - new Date(computedAt).getTime() <= STALENESS_MS) {
    const [{ data: cached, error }, { data: added }] = await Promise.all([
      supabase
        .from("user_trend_matches")
        .select("id,user_id,trend_signal_id,match_type,score,reasoning_json,created_at")
        .eq("user_id", userId)
        .order("score", { ascending: false }),
      // A piece added since then may be the one that a trend was missing.
      supabase.from("garments").select("id").eq("user_id", userId).gt("created_at", computedAt).limit(1)
    ]);

    if (error) throw new Error(error.message);
    if (!added?.length) return z.array(userTrendMatchSchema).parse(cached ?? []);
  }

  const [signals, garments, compatibleColourFamilies, profile] = await Promise.all([
    getTrendSignals(),
    listWardrobeGarments(ctx),
    getCompatibleColourFamilies(supabase),
    getAccountProfile(user)
  ]);

  const matches = computeUserTrendMatches({
    signals,
    garments,
    compatibleColourFamilies,
    userLocation: profile.preferred_location
  });
  const matchesWithUser = matches.map((m) => ({ ...m, user_id: userId }));

  const semanticUpgrades = await getSemanticUpgrades(supabase, userId, garments, matchesWithUser);
  if (!semanticUpgrades) {
    // Saving these would count as a fresh result and stop the next visit from trying again.
    return z.array(userTrendMatchSchema).parse(matchesWithUser);
  }
  const finalMatches = mergeMatches(matchesWithUser, semanticUpgrades);

  await upsertUserTrendMatches(userId, finalMatches, ctx);

  return z.array(userTrendMatchSchema).parse(finalMatches);
}

export async function upsertUserTrendMatches(
  userId: string,
  matches: UserTrendMatch[],
  ctx?: ServiceContext
): Promise<void> {
  if (matches.length === 0) return;
  const supabase = ctx ? ctx.supabase : await createClient();

  const computedAt = new Date().toISOString();
  const inserts: UserTrendMatchInsert[] = matches.map((m) => ({
    user_id: userId,
    trend_signal_id: m.trend_signal_id,
    match_type: m.match_type,
    score: m.score,
    reasoning_json: m.reasoning_json as never,
    // The age of the newest row decides when the matches are worked out again.
    created_at: computedAt
  }));

  const { error } = await supabase
    .from("user_trend_matches")
    .upsert(inserts as never, {
      onConflict: "user_id,trend_signal_id,match_type",
      ignoreDuplicates: false
    });

  if (error) throw new Error(`Failed to upsert trend matches: ${error.message}`);
}

/**
 * A deliberate "notify me about this one" signal, distinct from
 * user_trend_matches (a computed, recomputable match score) — see
 * app/api/cron/trend-expiry/route.ts, which reads this table to know who to
 * notify when a followed trend cools or goes flat.
 */
export async function followTrend(trendSignalId: string): Promise<void> {
  const user = await getRequiredUser();
  const supabase = await createClient();
  const parsedId = z.string().uuid().parse(trendSignalId);

  const { error } = await supabase
    .from("trend_follows")
    .upsert({ user_id: user.id, trend_signal_id: parsedId } as never, {
      onConflict: "user_id,trend_signal_id",
      ignoreDuplicates: true
    });

  if (error) {
    throw new Error(error.message);
  }
}

export async function unfollowTrend(trendSignalId: string): Promise<void> {
  const user = await getRequiredUser();
  const supabase = await createClient();
  const parsedId = z.string().uuid().parse(trendSignalId);

  const { error } = await supabase
    .from("trend_follows")
    .delete()
    .eq("user_id", user.id)
    .eq("trend_signal_id", parsedId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function isTrendFollowed(trendSignalId: string): Promise<boolean> {
  const user = await getRequiredUser();
  const supabase = await createClient();
  const parsedId = z.string().uuid().parse(trendSignalId);

  const { data } = await supabase
    .from("trend_follows")
    .select("id")
    .eq("user_id", user.id)
    .eq("trend_signal_id", parsedId)
    .maybeSingle();

  return data !== null;
}

export async function getTrendStories(): Promise<TrendStory[]> {
  const supabase = await createClient();
  // trend_stories is not yet in generated Supabase types; cast to bypass
  const { data, error } = await (supabase as any)
    .from("trend_stories")
    .select(
      "id,headline,framing,momentum_label,dominant_type,attributed_houses,attributed_people,signal_ids,status,confidence_score,created_at,refreshed_at"
    )
    .order("confidence_score", { ascending: false, nullsFirst: false })
    .order("refreshed_at", { ascending: false });

  if (error) {
    if (isMissingRelationError(error)) {
      console.warn(
        "[trends] trend_stories table is not available; rendering trend signals without story cards."
      );
      return [];
    }
    throw new Error((error as { message: string }).message);
  }
  return z.array(trendStorySchema).parse(data ?? []);
}

export interface TrendStoryWithMatches {
  story: TrendStory;
  matchingGarmentIds: string[];
  bestMatchType: UserTrendMatch["match_type"] | null;
  bestScore: number;
}

const MATCH_TYPE_RANK: Record<UserTrendMatch["match_type"], number> = {
  exact_match: 3,
  adjacent_match: 2,
  styling_match: 1,
  missing_piece: 0
};

export function assembleStoryMatches(
  stories: TrendStory[],
  matches: UserTrendMatch[]
): TrendStoryWithMatches[] {
  const matchesBySignalId = new Map<string, UserTrendMatch[]>();
  for (const m of matches) {
    const group = matchesBySignalId.get(m.trend_signal_id) ?? [];
    group.push(m);
    matchesBySignalId.set(m.trend_signal_id, group);
  }

  return stories.map((story) => {
    const storyMatches = (story.signal_ids ?? []).flatMap(
      (sid) => matchesBySignalId.get(sid) ?? []
    );

    const garmentIds = [
      ...new Set(
        storyMatches.flatMap((m) => {
          const reasoning = m.reasoning_json as {
            matched_garment_ids?: string[];
          };
          return reasoning.matched_garment_ids ?? [];
        })
      )
    ];

    const bestMatch = [...storyMatches].sort(
      (a, b) =>
        MATCH_TYPE_RANK[b.match_type] - MATCH_TYPE_RANK[a.match_type]
    )[0];

    return {
      story,
      matchingGarmentIds: garmentIds,
      bestMatchType: bestMatch?.match_type ?? null,
      bestScore: bestMatch?.score ?? 0
    };
  });
}

export async function getUserTrendStoryMatches(
  userId: string,
  stories: TrendStory[]
): Promise<TrendStoryWithMatches[]> {
  const matches = await getUserTrendMatches(userId);
  return assembleStoryMatches(stories, matches);
}
