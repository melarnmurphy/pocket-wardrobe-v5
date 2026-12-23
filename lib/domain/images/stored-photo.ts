/**
 * Addresses for private photos, shared by the image route and the component that uses it.
 *
 * A signed Storage address carries a new token whenever it is signed again, so a browser
 * treats the same photo as a new one. The address made here depends only on the photo and
 * the width, which means that a saved copy keeps matching.
 */
export const PHOTO_WIDTHS = [128, 256, 384, 640, 828, 1080, 1600] as const;
export type PhotoWidth = (typeof PHOTO_WIDTHS)[number];

const PHOTO_BUCKETS = [
  "garment-originals",
  "garment-cutouts",
  "lookbook-images",
  "wear-event-photos",
  "avatar-photos",
  "receipt-uploads"
];

/** Uploads are named with these characters only, so anything else is not one of our photos. */
const SEGMENT = /^(?!\.{1,2}$)[A-Za-z0-9._-]+$/;

export type StoredPhoto = { bucket: string; path: string };

/** Reads "bucket/user/file", or returns null when it cannot be a photo of ours. */
export function parsePhoto(photo: string): StoredPhoto | null {
  const [bucket, ...segments] = photo.split("/");
  if (!PHOTO_BUCKETS.includes(bucket) || segments.length < 2) return null;
  return segments.every((segment) => SEGMENT.test(segment)) ? { bucket, path: segments.join("/") } : null;
}

/** Finds "bucket/user/file" in a signed Storage address, or null for any other address. */
export function photoFromSignedUrl(url: string): string | null {
  const photo = /^https?:\/\/[^/]+\/storage\/v1\/object\/sign\/([^?#]+)\?/.exec(url)?.[1];
  return photo && parsePhoto(photo) ? photo : null;
}

export function parsePhotoWidth(value: string | null): PhotoWidth | null {
  return PHOTO_WIDTHS.find((width) => String(width) === value) ?? null;
}

/** The address of a photo at the smallest allowed width that is wide enough. */
export function photoAddress(photo: string, width: number): string {
  const allowed = PHOTO_WIDTHS.find((candidate) => candidate >= width) ?? PHOTO_WIDTHS[PHOTO_WIDTHS.length - 1];
  return `/api/images?photo=${encodeURIComponent(photo)}&w=${allowed}`;
}
