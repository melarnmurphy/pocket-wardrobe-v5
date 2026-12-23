"use client";

import Image, { type ImageLoaderProps, type ImageProps } from "next/image";
import { useState } from "react";
import { photoAddress, photoFromSignedUrl } from "@/lib/domain/images/stored-photo";

const loadPhoto = ({ src, width }: ImageLoaderProps) => photoAddress(src, width);

/**
 * A photo from Storage, given by its signed address and loaded through /api/images at about
 * the size it is shown. Next.js's own optimiser is not used, because it keeps its copies in a
 * cache that everyone shares. Any other address, such as a photo that was just chosen, loads
 * as it is, and so does a photo that the route cannot resize.
 */
export function StoredImage({ src, alt, unoptimized, ...props }: Omit<ImageProps, "src" | "loader" | "onError"> & { src: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const photo = unoptimized ? null : photoFromSignedUrl(src);

  if (!photo || photo === failed) return <Image {...props} src={src} alt={alt} unoptimized />;
  return <Image {...props} src={photo} alt={alt} loader={loadPhoto} onError={() => setFailed(photo)} />;
}
