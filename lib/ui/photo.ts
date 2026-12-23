/** A form can carry about 4.5MB in all, so its files stay under this. */
export const MAX_FORM_FILE_BYTES = 4 * 1024 * 1024;

export type PhotoUse = "piece" | "receipt" | "lookbook" | "scan" | "avatar";

/** Print on a receipt has to stay readable, so a receipt keeps the most detail and never needs a clear ground. */
const USES: Record<PhotoUse, { longestEdge: number; keepsTransparency: boolean }> = {
  piece: { longestEdge: 2400, keepsTransparency: true },
  receipt: { longestEdge: 3600, keepsTransparency: false },
  lookbook: { longestEdge: 2000, keepsTransparency: true },
  scan: { longestEdge: 1600, keepsTransparency: false },
  avatar: { longestEdge: 2000, keepsTransparency: true }
};

/** Each try is smaller than the one before. The first keeps the full size, and most photos need no other. */
const TRIES = [
  { scale: 1, quality: 0.86 },
  { scale: 1, quality: 0.7 },
  { scale: 0.75, quality: 0.7 },
  { scale: 0.55, quality: 0.7 },
  { scale: 0.4, quality: 0.7 }
];

const EXTENSIONS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export const photoExtension = (type: string) => EXTENSIONS[type] ?? "jpg";

const isHeic = (file: File) => /^image\/hei[cf]/.test(file.type) || /\.hei[cf]$/i.test(file.name);

/** Some browsers give a HEIC photo no type, so its name counts too. */
export const isPhoto = (file: File) => file.type.startsWith("image/") || isHeic(file);

export type RedrawnPhoto = { blob: Blob; width: number; height: number };

/**
 * Redraws a photo the right way up, no larger than it needs to be. A phone writes the
 * place where a photo was taken into the file, which for clothes is usually someone's
 * home, and redrawing leaves that behind.
 */
export async function redrawPhoto(
  photo: Blob,
  {
    longestEdge,
    keepsTransparency = true,
    maxBytes = Infinity
  }: { longestEdge: number; keepsTransparency?: boolean; maxBytes?: number }
): Promise<RedrawnPhoto> {
  const image = await createImageBitmap(photo, { imageOrientation: "from-image" });
  try {
    const type = keepsTransparency && (photo.type === "image/png" || photo.type === "image/webp") ? photo.type : "image/jpeg";
    const fit = Math.min(1, longestEdge / Math.max(image.width, image.height));
    // A PNG has no quality setting, so a second try at the same size would change nothing.
    const tries = type === "image/png" ? TRIES.filter(({ quality, scale }) => scale < 1 || quality === TRIES[0].quality) : TRIES;

    let redrawn: RedrawnPhoto | null = null;
    for (const { scale, quality } of tries) {
      redrawn = await draw(image, fit * scale, type, quality);
      if (redrawn.blob.size <= maxBytes) break;
    }
    if (!redrawn) throw new Error("The photo could not be redrawn.");
    return redrawn;
  } finally {
    image.close();
  }
}

async function draw(image: ImageBitmap, scale: number, type: string, quality: number): Promise<RedrawnPhoto> {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("The photo could not be redrawn.");
  if (type === "image/jpeg") {
    // A JPEG cannot be clear, and without this a clear ground turns black.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  if (!blob) throw new Error("The photo could not be redrawn.");
  return { blob, width: canvas.width, height: canvas.height };
}

export type PreparedPhoto =
  | { status: "ready"; file: File; width: number; height: number }
  | { status: "failed"; message: string };

/** Makes a photo small enough for a form to send, or says what to do when it cannot be used. */
export async function preparePhoto(
  photo: File,
  use: PhotoUse,
  maxBytes: number = MAX_FORM_FILE_BYTES
): Promise<PreparedPhoto> {
  try {
    const { blob, width, height } = await redrawPhoto(photo, { ...USES[use], maxBytes });
    if (blob.size > maxBytes) {
      return {
        status: "failed",
        message: "That photo is still over 4MB after we made it smaller. Take a screenshot of it, then choose the screenshot."
      };
    }
    const name = `${photo.name.replace(/\.[^.]+$/, "") || "photo"}.${photoExtension(blob.type)}`;
    return { status: "ready", file: new File([blob], name, { type: blob.type }), width, height };
  } catch {
    return {
      status: "failed",
      message: isHeic(photo)
        ? "This browser cannot open HEIC photos. Save or export the photo as a JPEG, then choose it again."
        : "We could not open that photo. Choose a JPEG, PNG or WEBP instead."
    };
  }
}
