"use client";

import { useState } from "react";
import { CutoutTile } from "@/components/garderobe";

/** One large photo, with the others beside it to choose from. */
export function PhotoGallery({ photos, title, dimmed }: { photos: string[]; title: string; dimmed?: boolean }) {
  const [index, setIndex] = useState(0);
  const count = photos.length;

  return (
    <div className="flex max-w-[560px] flex-col gap-s14">
      <CutoutTile
        src={photos[index] ?? null}
        alt={count > 1 ? `${title}, photo ${index + 1} of ${count}` : title}
        dimmed={dimmed}
        priority
        sizes="(min-width: 768px) 560px, 100vw"
      />
      {count > 1 ? (
        <div role="group" aria-label="photos" className="grid grid-cols-5 gap-s8">
          {photos.map((photo, position) => (
            <button
              key={photo}
              type="button"
              aria-label={`show photo ${position + 1}`}
              aria-pressed={position === index}
              onClick={() => setIndex(position)}
              className={`rounded-tile border press ${position === index ? "border-ink" : "border-transparent hover:border-line-control"}`}
            >
              <CutoutTile src={photo} alt="" sizes="110px" />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
