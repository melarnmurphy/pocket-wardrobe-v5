import sharp from "sharp";
import type { PhotoWidth } from "./stored-photo";

/** Phones take photos of about 50 megapixels, so this is higher than the limit for a form upload. */
const MAX_SOURCE_PIXELS = 64_000_000;
const READABLE_FORMATS = ["jpeg", "png", "webp", "gif", "heif"];

/**
 * Makes a WebP copy no wider than asked, the right way up, with any transparency kept.
 * Sharp leaves out the metadata unless it is told to keep it, so the place where a photo
 * was taken never reaches the copy.
 */
export async function resizePhoto(source: Buffer, width: PhotoWidth): Promise<Buffer> {
  const image = sharp(source, { limitInputPixels: MAX_SOURCE_PIXELS });
  const { format } = await image.metadata();
  if (!format || !READABLE_FORMATS.includes(format)) throw new Error("That photo format cannot be resized.");

  return image
    .autoOrient()
    // The height limit keeps a very tall photo below the 4.5MB that Vercel lets a function return.
    .resize({ width, height: width * 3, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 78 })
    .toBuffer();
}
