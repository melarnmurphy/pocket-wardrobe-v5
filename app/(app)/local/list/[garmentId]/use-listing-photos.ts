"use client";

import { useEffect, useRef, useState } from "react";
import { copyWardrobePhoto, photoProblem, uploadListingPhoto } from "./photo-upload";

/** The API accepts up to 12 photos on a listing. */
export const MAX_PHOTOS = 12;

export type WardrobePhoto = {
  path: string;
  url: string;
  /** Straight from a camera, so a copy without its location is what gets listed. */
  needsCopy: boolean;
};

export type ListingPhoto = {
  key: string;
  url: string;
  selected: boolean;
  status: "ready" | "adding" | "failed";
};

type Source = { path: string | null; load: () => Promise<string> };

/**
 * The photos on a listing: the piece's own, already chosen, and any that are
 * added here. Each one succeeds or fails alone, so one bad photo never costs the
 * person the others or what they have typed.
 */
export function useListingPhotos(garmentId: string, wardrobe: WardrobePhoto[]) {
  const [photos, setPhotos] = useState<ListingPhoto[]>(() =>
    wardrobe.map((photo, index) => ({
      key: photo.path,
      url: photo.url,
      selected: index < MAX_PHOTOS,
      status: "ready"
    }))
  );
  const [problem, setProblem] = useState<string | null>(null);
  const sources = useRef<Map<string, Source> | null>(null);
  const running = useRef(new Map<string, Promise<string | null>>());
  const previews = useRef<string[]>([]);

  const sourceOf = (key: string): Source | undefined => {
    sources.current ??= new Map(
      wardrobe.map((photo) => [
        photo.path,
        {
          path: photo.needsCopy ? null : photo.path,
          load: () => copyWardrobePhoto(garmentId, photo.url)
        }
      ])
    );
    return sources.current.get(key);
  };

  useEffect(() => () => previews.current.forEach((url) => URL.revokeObjectURL(url)), []);

  const patch = (key: string, change: Partial<ListingPhoto>) =>
    setPhotos((current) => current.map((photo) => (photo.key === key ? { ...photo, ...change } : photo)));

  /** Resolves to the storage path, or null when the photo could not be added. */
  const load = (key: string): Promise<string | null> => {
    const source = sourceOf(key);
    if (!source) return Promise.resolve(null);
    if (source.path) return Promise.resolve(source.path);
    const already = running.current.get(key);
    if (already) return already;

    patch(key, { status: "adding" });
    const work = source
      .load()
      .then((path) => {
        source.path = path;
        patch(key, { status: "ready" });
        return path;
      })
      .catch(() => {
        patch(key, { status: "failed" });
        return null;
      })
      .finally(() => running.current.delete(key));
    running.current.set(key, work);
    return work;
  };

  const add = (files: File[]) => {
    const problems = files.map(photoProblem).filter((text) => text !== null);
    const usable = files.filter((file) => photoProblem(file) === null);
    const room = MAX_PHOTOS - photos.filter((photo) => photo.selected).length;
    if (usable.length > room) problems.push(`A listing can have up to ${MAX_PHOTOS} photos.`);
    setProblem(problems[0] ?? null);

    const added = usable.slice(0, Math.max(0, room)).map((file) => {
      const key = crypto.randomUUID();
      const url = URL.createObjectURL(file);
      previews.current.push(url);
      sourceOf(key);
      sources.current?.set(key, { path: null, load: () => uploadListingPhoto(garmentId, file) });
      return { key, url, selected: true, status: "adding" as const };
    });
    setPhotos((current) => [...current, ...added]);
    for (const photo of added) void load(photo.key);
  };

  const toggle = (key: string) => {
    const photo = photos.find((item) => item.key === key);
    if (!photo) return;
    if (!photo.selected && photos.filter((item) => item.selected).length >= MAX_PHOTOS) {
      setProblem(`A listing can have up to ${MAX_PHOTOS} photos.`);
      return;
    }
    setProblem(null);
    patch(key, { selected: !photo.selected });
  };

  const retry = (key: string) => {
    setProblem(null);
    void load(key);
  };

  /** Waits for the chosen photos and returns their paths in order, or null after saying what is wrong. */
  const collect = async (): Promise<string[] | null> => {
    const chosen = photos.filter((photo) => photo.selected);
    if (!chosen.length) {
      setProblem("Choose at least one photo, so that people can see the piece.");
      return null;
    }
    const paths = await Promise.all(chosen.map((photo) => load(photo.key)));
    const complete = paths.filter((path) => path !== null);
    if (complete.length < chosen.length) {
      setProblem("A photo could not be added. Try it again, or leave it out.");
      return null;
    }
    setProblem(null);
    return complete;
  };

  return { photos, problem, add, toggle, retry, collect };
}
