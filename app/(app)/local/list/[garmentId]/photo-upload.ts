import { createClient } from "@/lib/supabase/client";
import { classifyUploadFile } from "@/lib/domain/ingestion/limits.shared";
import { photoExtension, redrawPhoto } from "@/lib/ui/photo";

const BUCKET = "garment-originals";
const LONGEST_EDGE = 2000;

export const ACCEPTED_PHOTOS = "image/jpeg,image/png,image/webp";

/** Says why a file cannot be used, or null when it can. */
export function photoProblem(file: { name: string; type: string; size: number }): string | null {
  const check = classifyUploadFile(file);
  if (check === "unsupported_format") return `${file.name} is not a photo Garderobe can open. Choose a JPEG, PNG or WebP.`;
  if (check === "too_large") return `${file.name} is over 20 MB. Choose a smaller photo.`;
  return null;
}

/**
 * Sends a photo from the browser to the seller's own folder, and returns its storage path.
 * It is redrawn first, so a stranger never learns where it was taken.
 */
export async function uploadListingPhoto(garmentId: string, photo: Blob): Promise<string> {
  const { blob: redrawn } = await redrawPhoto(photo, { longestEdge: LONGEST_EDGE });
  const supabase = createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("The session has ended.");

  const path = `${data.user.id}/local-listing/${garmentId}/${crypto.randomUUID()}.${photoExtension(redrawn.type)}`;
  const upload = await supabase.storage.from(BUCKET).upload(path, redrawn, {
    cacheControl: "3600",
    contentType: redrawn.type,
    upsert: false
  });
  if (upload.error) throw upload.error;
  return path;
}

/** Makes a redrawn copy of a photo that is already in the wardrobe. */
export async function copyWardrobePhoto(garmentId: string, url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("The photo could not be read.");
  return uploadListingPhoto(garmentId, await response.blob());
}
