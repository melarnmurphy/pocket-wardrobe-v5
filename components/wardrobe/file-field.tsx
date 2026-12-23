"use client";

import { FileText, ImagePlus, X } from "lucide-react";
import Image from "next/image";
import { useId, useState } from "react";
import { FieldError } from "@/components/garderobe";
import { useFilePreview } from "@/components/wardrobe/use-file-preview";
import { isPhoto, type PhotoUse } from "@/lib/ui/photo";

type FileFieldProps = {
  label: string;
  name: string;
  accept: string;
  prompt: string;
  hint?: string;
  required?: boolean;
  /** Sends the picture's size with the form, for actions that store it. */
  withSize?: boolean;
  /** What a photo here is for, which decides how much detail it keeps. Without it, files are sent untouched. */
  photoUse?: PhotoUse;
};

/**
 * Chooses one photo or document. The box keeps its height once a file is chosen, so the
 * form under it stays where it was.
 */
export function FileField({ label, name, accept, prompt, hint, required, withSize = false, photoUse }: FileFieldProps) {
  const id = useId();
  const [isDragging, setIsDragging] = useState(false);
  const { inputRef, file, previewUrl, size, problem, isPreparing, choose, clear } = useFilePreview(photoUse);
  const takesOnlyPhotos = accept === "image/*";

  return (
    <div className="flex flex-col gap-s8">
      <span id={`${id}-label`} className="text-body text-ink">
        {label}
      </span>
      <div
        className="relative"
        onDragOver={(event) => {
          event.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setIsDragging(false);
          const dropped = event.dataTransfer.files?.[0];
          if (dropped && (!takesOnlyPhotos || isPhoto(dropped))) void choose(dropped);
        }}
      >
        <input
          ref={inputRef}
          id={id}
          type="file"
          name={name}
          accept={accept}
          required={required}
          aria-describedby={hint ? `${id}-hint` : undefined}
          onChange={(event) => void choose(event.currentTarget.files?.[0] ?? null)}
          className="peer sr-only"
        />
        <label
          htmlFor={id}
          className={[
            "relative flex h-52 cursor-pointer flex-col items-center justify-center gap-s8 overflow-hidden rounded-tile border border-dashed px-s20 text-center",
            "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-oxblood",
            isDragging ? "border-oxblood bg-blush text-blush-ink" : "border-line-control bg-paper text-slate hover:border-ink"
          ].join(" ")}
        >
          {previewUrl ? (
            <Image src={previewUrl} alt="the photo you chose" fill unoptimized sizes="400px" className="object-contain" />
          ) : (
            <>
              {file ? (
                <FileText size={24} strokeWidth={1.25} aria-hidden="true" />
              ) : (
                <ImagePlus size={24} strokeWidth={1.25} aria-hidden="true" />
              )}
              <span className="max-w-full truncate text-body">{file ? file.name : isPreparing ? "getting your photo ready" : prompt}</span>
            </>
          )}
        </label>
        {file ? (
          <button
            type="button"
            aria-label={`remove ${file.name}`}
            onClick={clear}
            className="absolute right-s8 top-s8 flex size-9 items-center justify-center rounded-full border border-line-section bg-cream text-ink hover:border-ink pointer-coarse:size-11"
          >
            <X size={15} strokeWidth={1.5} aria-hidden="true" />
          </button>
        ) : null}
      </div>
      <p id={`${id}-hint`} className="min-h-5 truncate text-meta text-ink-meta">
        {file ? file.name : hint}
      </p>
      {problem ? <FieldError>{problem}</FieldError> : null}
      {withSize ? (
        <>
          <input type="hidden" name="source_width" value={size?.width ?? ""} />
          <input type="hidden" name="source_height" value={size?.height ?? ""} />
        </>
      ) : null}
    </div>
  );
}

export function PhotoField(props: Pick<FileFieldProps, "label" | "hint" | "required" | "withSize">) {
  return <FileField name="image" accept="image/*" photoUse="piece" prompt="choose a photo, or drop one here" {...props} />;
}
