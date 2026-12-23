"use client";

import { FileText } from "lucide-react";
import { useState } from "react";
import { StoredImage } from "@/components/garderobe";
import type { PendingDraft } from "@/lib/domain/ingestion/service";
import { cropToFrame, type Size } from "@/lib/domain/wardrobe/draft-review";

const FRAME = { width: 96, height: 123 };

/** The photo a draft came from, moved so that the piece itself fills the frame. */
export function DraftPhoto({ draft }: { draft: PendingDraft }) {
  const { source_image_width: width, source_image_height: height, preview_url: src } = draft;
  const [loadedSize, setLoadedSize] = useState<Size | null>(null);
  const photo = width && height ? { width, height } : loadedSize;
  const crop = draft.payload.bbox && photo ? cropToFrame(draft.payload.bbox, photo, FRAME) : null;

  return (
    <div style={FRAME} className="relative shrink-0 overflow-hidden rounded-tile bg-paper">
      {src && draft.preview_kind === "image" ? (
        <StoredImage
          src={src}
          alt=""
          width={photo?.width ?? FRAME.width}
          height={photo?.height ?? FRAME.height}
          sizes={`${Math.ceil(crop?.width ?? FRAME.height)}px`}
          // The box is measured in the original's pixels, so its size has to come from the original.
          unoptimized={Boolean(draft.payload.bbox && !(width && height))}
          onLoad={({ currentTarget }) =>
            setLoadedSize({ width: currentTarget.naturalWidth, height: currentTarget.naturalHeight })
          }
          className={crop ? "max-w-none" : "size-full object-cover"}
          style={
            crop
              ? {
                  width: crop.width,
                  height: crop.height,
                  transform: `translate(${-crop.offsetX}px, ${-crop.offsetY}px)`
                }
              : undefined
          }
        />
      ) : (
        <span className="flex size-full items-center justify-center text-ink-meta">
          <FileText size={24} strokeWidth={1.25} aria-hidden="true" />
        </span>
      )}
    </div>
  );
}
