import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";
import { resizePhoto } from "@/lib/domain/images/resize";
import { parsePhoto, parsePhotoWidth } from "@/lib/domain/images/stored-photo";
import { MAX_UPLOAD_BYTES } from "@/lib/domain/ingestion/limits.shared";
import { logger } from "@/lib/observability/logger";
import { createClient } from "@/lib/supabase/server";

/** Change this when resizePhoto changes, so that browsers replace the copies they hold. */
const RENDITION = 1;

/**
 * Only the person's own browser may keep a copy, never a cache that people share. An upload
 * always gets a new path, so a day-old copy is still right.
 */
const CACHE_CONTROL = "private, max-age=86400";

function refuse(status: 400 | 404) {
  return new Response(null, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * One private photo at one of a few widths. Storage is read as the signed-in person, so its
 * policies decide who may see the photo, and a refusal looks the same as a missing photo.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const photo = parsePhoto(searchParams.get("photo") ?? "");
  const width = parsePhotoWidth(searchParams.get("w"));
  if (!photo || !width) return refuse(400);

  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(photo.bucket).download(photo.path);
  if (error || !data || data.size > MAX_UPLOAD_BYTES) return refuse(404);

  const source = Buffer.from(await data.arrayBuffer());
  const etag = `"${RENDITION}-${width}-${createHash("sha256").update(source).digest("base64url")}"`;
  const headers = { "Cache-Control": CACHE_CONTROL, ETag: etag };
  // A proxy that compresses a response marks its tag as weak.
  const held = request.headers.get("if-none-match")?.split(",").map((tag) => tag.trim().replace(/^W\//, ""));
  if (held?.includes(etag)) return new Response(null, { status: 304, headers });

  try {
    const body = await resizePhoto(source, width);
    return new Response(new Uint8Array(body), {
      headers: { ...headers, "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff" }
    });
  } catch (resizeError) {
    logger.error("photo_resize_failed", resizeError, { bucket: photo.bucket });
    return refuse(404);
  }
}
