import { createClient } from "@/lib/supabase/client";

type Upload = {
  storagePath: string;
  fileName: string;
  contentType: string;
  size: number;
};

/** An error whose message is written for the person who chose the photos. */
export class PhotoBatchError extends Error {}

const SESSION_ENDED = "You have been signed out. Sign in again, then choose these photos once more.";
const NOT_REACHED =
  "We could not reach Garderobe. Your photos are still here, so check your connection and try again.";
const PARALLEL_UPLOADS = 4;

/**
 * Sends the photos straight from the browser, a few at a time, and then starts reading
 * them. A photo that does not arrive is left out, and the others carry on.
 */
export async function uploadPhotoBatch(photos: File[], onUploaded: (count: number) => void): Promise<string> {
  try {
    return await uploadAndStart(photos, onUploaded);
  } catch (error) {
    throw error instanceof PhotoBatchError ? error : new PhotoBatchError(NOT_REACHED);
  }
}

async function uploadAndStart(photos: File[], onUploaded: (count: number) => void): Promise<string> {
  const supabase = createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new PhotoBatchError(SESSION_ENDED);

  const bucket = supabase.storage.from("garment-originals");
  const folder = `${data.user.id}/pipeline-uploads`;
  const uploads: Upload[] = [];
  const queue = [...photos];
  let finished = 0;

  const uploadFromQueue = async () => {
    for (let photo = queue.shift(); photo; photo = queue.shift()) {
      const storagePath = `${folder}/${Date.now()}-${crypto.randomUUID()}-${safeFileName(photo.name)}`;
      const upload = await bucket.upload(storagePath, photo, {
        cacheControl: "3600",
        contentType: photo.type,
        upsert: false
      });
      if (!upload.error) {
        uploads.push({ storagePath, fileName: photo.name, contentType: photo.type, size: photo.size });
      }
      finished += 1;
      onUploaded(finished);
    }
  };
  await Promise.all(Array.from({ length: PARALLEL_UPLOADS }, uploadFromQueue));

  if (!uploads.length) {
    throw new PhotoBatchError("None of these photos could be uploaded. Check your connection, then try again.");
  }

  const response = await fetch("/api/pipeline/batch", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ uploads })
  });
  // A timeout can answer with a page instead of JSON.
  const body = (await response.json().catch(() => ({}))) as { batchId?: string; error?: string };

  if (!response.ok || !body.batchId) {
    await bucket.remove(uploads.map((upload) => upload.storagePath));
    throw new PhotoBatchError(body.error ?? (response.status === 401 ? SESSION_ENDED : NOT_REACHED));
  }

  return body.batchId;
}

function safeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "-");
}
