"use client";

import { useEffect, useRef, useState } from "react";
import { classifyUploadFile } from "@/lib/domain/ingestion/limits.shared";

export type PickedPhoto = { file: File; previewUrl: string };
export type UnusableFile = "unsupported_format" | "too_large";

/** The photos chosen so far, with a local preview of each. */
export function usePickedPhotos(onUnusable: (reason: UnusableFile) => void) {
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const latest = useRef(photos);

  useEffect(() => {
    latest.current = photos;
  }, [photos]);

  useEffect(() => () => latest.current.forEach((photo) => URL.revokeObjectURL(photo.previewUrl)), []);

  return {
    photos,
    add: (files: Iterable<File>) => {
      const images = Array.from(files).filter((file) => file.type.startsWith("image/"));
      const usable = images.filter((file) => classifyUploadFile(file) === "ok");
      const problem = images.map((file) => classifyUploadFile(file)).find((check) => check !== "ok");
      setPhotos((current) => [
        ...current,
        ...usable.map((file) => ({ file, previewUrl: URL.createObjectURL(file) }))
      ]);
      if (problem) onUnusable(problem);
    },
    remove: (photo: PickedPhoto) => {
      URL.revokeObjectURL(photo.previewUrl);
      setPhotos((current) => current.filter((entry) => entry !== photo));
    }
  };
}
