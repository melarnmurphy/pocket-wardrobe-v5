import { Redis } from "@upstash/redis";
import type { createClient } from "@/lib/supabase/server";
import { logger } from "@/lib/observability/logger";

/**
 * Signed image URLs, reused between requests.
 *
 * A signed URL carries a fresh token each time one is made, so signing on every render makes
 * the browser download every image again. A URL is therefore reused for one hour out of its
 * two-hour life, which means that any page still has at least an hour of working images.
 *
 * Memory serves repeat requests to the same function instance, and Redis shares URLs between
 * instances when Upstash is configured. The Next.js data cache is unsuitable here, because
 * revalidatePath("/wardrobe") runs after every edit and would discard every URL with it.
 */
const URL_LIFETIME_SECONDS = 2 * 60 * 60;
const REUSE_SECONDS = 60 * 60;
const MAX_MEMORY_ENTRIES = 5000;
const REDIS_TIMEOUT_MS = 250;

export type StorageClient = Pick<Awaited<ReturnType<typeof createClient>>, "storage">;

type CachedUrl = { url: string; reuseUntil: number };

const memory = new Map<string, CachedUrl>();
let redis: Redis | null = null;

function getRedis(): Redis | null {
  if (redis) return redis;
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) return null;
  redis = new Redis({ url, token });
  return redis;
}

/** The project URL keeps preview and production apart when they share one Redis database. */
function cacheKey(userId: string, bucket: string, path: string) {
  return `pw:signed-url:${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""}:${userId}:${bucket}:${path}`;
}

function remember(key: string, entry: CachedUrl) {
  memory.delete(key);
  memory.set(key, entry);
  if (memory.size > MAX_MEMORY_ENTRIES) {
    memory.delete(memory.keys().next().value as string);
  }
}

/** Redis is an optimisation, so a slow or failing call is skipped rather than surfaced. */
async function tryRedis<T>(operation: (client: Redis) => Promise<T>): Promise<T | null> {
  const client = getRedis();
  if (!client) return null;

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation(client),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), REDIS_TIMEOUT_MS);
      })
    ]);
  } catch (error) {
    logger.error("signed_url_cache_unavailable", error);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Signs paths in one bucket for one user, keyed by path. A path that cannot be signed maps to
 * null, so one missing image never hides the page around it.
 */
export async function signStoragePaths(
  supabase: StorageClient,
  userId: string,
  bucket: string,
  paths: string[]
): Promise<Map<string, string | null>> {
  const uniquePaths = [...new Set(paths)];
  const urls = new Map<string, string | null>();
  const now = Date.now();
  // Every bucket keeps a user's files under a folder named after that user. Anything else is
  // signed under the caller's own permissions each time and is never cached.
  const isCacheable = (path: string) => path.startsWith(`${userId}/`);

  const use = (path: string, entry: CachedUrl | null | undefined) => {
    if (!entry || entry.reuseUntil <= now) return false;
    urls.set(path, entry.url);
    return true;
  };

  const notInMemory = uniquePaths.filter(
    (path) => isCacheable(path) && !use(path, memory.get(cacheKey(userId, bucket, path)))
  );

  if (notInMemory.length) {
    const shared = await tryRedis((client) =>
      client.mget<Array<CachedUrl | null>>(...notInMemory.map((path) => cacheKey(userId, bucket, path)))
    );
    shared?.forEach((entry, index) => {
      const path = notInMemory[index];
      if (entry && use(path, entry)) remember(cacheKey(userId, bucket, path), entry);
    });
  }

  const unsigned = uniquePaths.filter((path) => !urls.has(path));
  if (!unsigned.length) return urls;

  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrls(unsigned, URL_LIFETIME_SECONDS);

  if (error) {
    logger.error("signed_url_failed", error, { bucket });
  }

  const created: Array<[string, CachedUrl]> = [];
  for (const item of data ?? []) {
    if (!item.path) continue;
    urls.set(item.path, item.signedUrl || null);
    if (item.signedUrl && isCacheable(item.path)) {
      created.push([
        cacheKey(userId, bucket, item.path),
        { url: item.signedUrl, reuseUntil: now + REUSE_SECONDS * 1000 }
      ]);
    }
  }

  created.forEach(([key, entry]) => remember(key, entry));
  if (created.length) {
    await tryRedis((client) => {
      const pipeline = client.pipeline();
      created.forEach(([key, entry]) => pipeline.set(key, entry, { ex: REUSE_SECONDS }));
      return pipeline.exec();
    });
  }

  for (const path of unsigned) {
    if (!urls.has(path)) urls.set(path, null);
  }

  return urls;
}

const CUTOUT_FOLDERS = new Set(["draft-crops", "pipeline-cutouts"]);

/**
 * garment_images stores a path without its bucket, and image_type does not identify the bucket
 * either: a cutout made from a product link lives in garment-originals. The folder after the
 * user ID does identify it, for images already saved as well as new ones.
 */
export function garmentImageBucket(path: string): "garment-cutouts" | "garment-originals" {
  return CUTOUT_FOLDERS.has(path.split("/")[1]) ? "garment-cutouts" : "garment-originals";
}

/** Signs garment_images paths from whichever bucket holds each one, keyed by path. */
export async function signGarmentImagePaths(
  supabase: StorageClient,
  userId: string,
  paths: string[]
): Promise<Map<string, string | null>> {
  const signed = await Promise.all(
    (["garment-originals", "garment-cutouts"] as const).map((bucket) =>
      signStoragePaths(supabase, userId, bucket, paths.filter((path) => garmentImageBucket(path) === bucket))
    )
  );
  return new Map(signed.flatMap((urls) => [...urls]));
}
