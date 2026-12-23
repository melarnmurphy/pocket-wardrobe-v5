"use client";

import { useState } from "react";
import Image from "next/image";
import { DestructiveActionButton } from "@/components/destructive-action-button";
import { FieldError } from "@/components/garderobe";
import { useFilePreview } from "@/components/wardrobe/use-file-preview";
import { isPhoto } from "@/lib/ui/photo";

/** Chooses one photo for a reference, by pressing, by dropping or from the keyboard. */
export function LookbookImageUpload({ name, accept }: { name: string; accept?: string }) {
  const { inputRef, file, previewUrl, problem, isPreparing, choose, clear } = useFilePreview("lookbook");
  const [dragActive, setDragActive] = useState(false);

  function handleDrop(event: React.DragEvent) {
    event.preventDefault();
    setDragActive(false);
    const dropped = event.dataTransfer.files?.[0];
    if (dropped && isPhoto(dropped)) void choose(dropped);
  }

  return (
    <div>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
      >
        <label
          className={[
            "block cursor-pointer rounded-control border border-dashed has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-oxblood",
            dragActive ? "border-oxblood bg-paper" : "border-line-control hover:border-ink"
          ].join(" ")}
        >
          {previewUrl ? (
            <span className="relative block h-72">
              <Image
                src={previewUrl}
                alt="the photo you chose"
                fill
                unoptimized
                sizes="400px"
                className="object-contain p-s8"
              />
            </span>
          ) : (
            <span className="block px-s20 py-s32 text-center">
              <span className="block text-item text-ink">{isPreparing ? "getting your photo ready" : "choose a photo"}</span>
              <span className="block pt-s4 text-meta text-ink-meta">
                Or drop one here. JPG, PNG or WEBP. Only you can see it.
              </span>
            </span>
          )}
          <input
            ref={inputRef}
            type="file"
            name={name}
            accept={accept}
            aria-label={file ? "choose a different photo" : undefined}
            className="sr-only"
            onChange={(event) => void choose(event.currentTarget.files?.[0] ?? null)}
          />
        </label>
      </div>
      {file ? (
        <div className="flex items-center justify-between gap-s14 pt-s8">
          <p className="min-w-0 truncate text-meta text-ink-meta">{file.name}</p>
          <DestructiveActionButton
            idleLabel="remove"
            pendingLabel="removing"
            confirmLabel="confirm remove"
            buttonType="button"
            onConfirm={clear}
          />
        </div>
      ) : null}
      {problem ? <FieldError>{problem}</FieldError> : null}
    </div>
  );
}
