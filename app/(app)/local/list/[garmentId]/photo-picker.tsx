"use client";

import { Check, Plus } from "lucide-react";
import { useId } from "react";
import { CutoutTile, FieldError, Tag } from "@/components/garderobe";
import { ACCEPTED_PHOTOS } from "./photo-upload";
import type { ListingPhoto } from "./use-listing-photos";

type PhotoPickerProps = {
  photos: ListingPhoto[];
  problem: string | null;
  onAdd: (files: File[]) => void;
  onToggle: (key: string) => void;
  onRetry: (key: string) => void;
};

/** The photos that go on the listing. Pressing one leaves it out or puts it back. */
export function PhotoPicker({ photos, problem, onAdd, onToggle, onRetry }: PhotoPickerProps) {
  const id = useId();
  const adding = photos.filter((photo) => photo.status === "adding").length;

  return (
    <fieldset aria-describedby={`${id}-hint ${id}-problem`} className="min-w-0">
      <legend className="pb-s8 text-body text-ink">photos</legend>
      <p id={`${id}-hint`} className="pb-s14 text-meta text-ink-meta">
        {photos.length
          ? "The ticked photos go on the listing. Press one to leave it out. A photo of it being worn helps most."
          : "Add at least one. A photo of it being worn helps most."}
      </p>
      <ul className="grid grid-cols-3 gap-s14 sm:grid-cols-4">
        {photos.map((photo, index) => (
          <li key={photo.key} className="flex flex-col gap-s4">
            <button
              type="button"
              aria-pressed={photo.selected}
              aria-label={`photo ${index + 1}`}
              onClick={() => onToggle(photo.key)}
              className={`relative rounded-tile border press ${photo.selected ? "border-ink" : "border-line-control"}`}
            >
              <CutoutTile src={photo.url} alt="" dimmed={!photo.selected || photo.status === "adding"} sizes="160px">
                {photo.status === "adding" ? <Tag>adding</Tag> : null}
                {photo.status === "failed" ? <Tag tone="attention">not added</Tag> : null}
              </CutoutTile>
              {photo.selected ? (
                <span className="absolute right-s8 top-s8 flex size-6 items-center justify-center rounded-full bg-ink text-cream">
                  <Check size={13} strokeWidth={1.5} aria-hidden="true" />
                </span>
              ) : null}
            </button>
            {photo.status === "failed" ? (
              <button
                type="button"
                aria-label={`try photo ${index + 1} again`}
                onClick={() => onRetry(photo.key)}
                className="min-h-8 rounded-control text-left text-meta font-medium text-oxblood underline underline-offset-4 pointer-coarse:min-h-11"
              >
                try again
              </button>
            ) : null}
          </li>
        ))}
        <li>
          {/* The input is hidden from view but not from the keyboard, and its label shows the focus ring. */}
          <label className="relative flex aspect-[.78] cursor-pointer flex-col items-center justify-center gap-s8 rounded-tile border border-dashed border-line-control text-meta text-slate press hover:border-ink hover:text-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-oxblood">
            <Plus size={18} strokeWidth={1.5} aria-hidden="true" />
            add photos
            <input
              type="file"
              accept={ACCEPTED_PHOTOS}
              multiple
              className="sr-only"
              onChange={(event) => {
                const files = Array.from(event.target.files ?? []);
                event.target.value = "";
                if (files.length) onAdd(files);
              }}
            />
          </label>
        </li>
      </ul>
      <p role="status" className="sr-only">
        {adding ? `adding ${adding === 1 ? "1 photo" : `${adding} photos`}` : ""}
      </p>
      <div id={`${id}-problem`}>
        {problem ? (
          <div className="pt-s8">
            <FieldError>{problem}</FieldError>
          </div>
        ) : null}
      </div>
    </fieldset>
  );
}
