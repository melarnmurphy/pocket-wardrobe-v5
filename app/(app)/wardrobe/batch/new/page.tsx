"use client";

import { ImagePlus, X } from "lucide-react";
import type { Route } from "next";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type DragEvent } from "react";
import { FieldError, PageHeader, PillButton } from "@/components/garderobe";
import { CardGrid, PageFrame } from "@/components/garderobe/templates";
import { PhotoLibraryPermissionDialog } from "@/components/garderobe/wardrobe/photo-library-permission-dialog";
import { UploadFailedDialog } from "@/components/garderobe/wardrobe/upload-failed-dialog";
import { PhotoBatchError, uploadPhotoBatch } from "@/components/wardrobe/upload-photo-batch";
import { usePickedPhotos, type UnusableFile } from "@/components/wardrobe/use-picked-photos";

const PERMISSION_FLAG = "gw.photoLibraryPermissionGranted";

/** Chooses many photos at once, and then sends them to be read. */
export default function ChoosePhotosPage() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isAskingForLibrary, setIsAskingForLibrary] = useState(false);
  const [unusable, setUnusable] = useState<UnusableFile | null>(null);
  const [uploadedCount, setUploadedCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isSending, startSending] = useTransition();
  const { photos, add, remove } = usePickedPhotos(setUnusable);
  const count = `${photos.length} ${photos.length === 1 ? "photo" : "photos"}`;

  const openLibrary = () => {
    if (hasLibraryPermission()) inputRef.current?.click();
    else setIsAskingForLibrary(true);
  };

  const send = () =>
    startSending(async () => {
      setError(null);
      setUploadedCount(0);
      try {
        const batchId = await uploadPhotoBatch(
          photos.map((photo) => photo.file),
          setUploadedCount
        );
        router.push(`/wardrobe/batch/${batchId}` as Route);
      } catch (failure) {
        setError(failure instanceof PhotoBatchError ? failure.message : "These photos were not sent. Try again.");
      }
    });

  const dropTarget = {
    onDragOver: (event: DragEvent) => {
      event.preventDefault();
      setIsDragging(true);
    },
    onDragLeave: () => setIsDragging(false),
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      setIsDragging(false);
      if (!isSending) add(event.dataTransfer.files);
    }
  };

  return (
    <PageFrame>
      <PageHeader
        title="add from photos"
        summary={photos.length ? `${count} chosen` : "One piece in each photo gives the best result."}
        back={{ href: "/wardrobe", label: "wardrobe" }}
        actions={
          photos.length ? (
            <PillButton
              type="button"
              size="compact"
              variant="secondary"
              fullWidth={false}
              disabled={isSending}
              onClick={openLibrary}
            >
              add more
            </PillButton>
          ) : undefined
        }
      />

      <div className="pt-s20 md:pt-s32" {...dropTarget}>
        {photos.length ? (
          <div className={isDragging ? "rounded-tile outline-2 outline-offset-8 outline-oxblood" : ""}>
            <CardGrid>
              {photos.map((photo, index) => (
                <div key={photo.previewUrl} className="relative aspect-[.78] overflow-hidden rounded-tile bg-paper">
                  <Image
                    src={photo.previewUrl}
                    alt={`chosen photo ${index + 1}`}
                    fill
                    unoptimized
                    sizes="(min-width: 1024px) 25vw, 50vw"
                    className="object-cover"
                  />
                  <button
                    type="button"
                    aria-label={`remove photo ${index + 1}`}
                    disabled={isSending}
                    onClick={() => remove(photo)}
                    className="absolute right-s8 top-s8 flex size-9 items-center justify-center rounded-full border border-line-section bg-cream text-ink hover:border-ink disabled:opacity-45 pointer-coarse:size-11"
                  >
                    <X size={15} strokeWidth={1.5} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </CardGrid>
          </div>
        ) : (
          <button
            type="button"
            onClick={openLibrary}
            className={`flex min-h-[38svh] md:min-h-[52vh] w-full flex-col items-center justify-center gap-s14 rounded-tile border border-dashed px-s20 text-center text-item ${
              isDragging
                ? "border-oxblood bg-blush text-blush-ink"
                : "border-line-control text-slate hover:border-ink hover:text-ink"
            }`}
          >
            <ImagePlus size={28} strokeWidth={1.25} aria-hidden="true" />
            <span className="pointer-coarse:hidden">drop photos here, or choose them from your library</span>
            <span className="hidden pointer-coarse:inline">choose photos from your library</span>
          </button>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          aria-label="photos"
          className="hidden"
          onChange={(event) => {
            if (event.target.files) add(event.target.files);
            event.target.value = "";
          }}
        />
      </div>

      {photos.length ? (
        <div className="dock -mx-s20 mt-s32 flex flex-col gap-s14 border-t border-line-section bg-paper-warm px-s20 pt-s14 md:mx-0 md:flex-row md:items-center md:justify-end md:bg-cream md:px-0">
          {error ? (
            <div className="md:mr-auto">
              <FieldError>{error}</FieldError>
            </div>
          ) : null}
          <PillButton
            type="button"
            className="md:w-auto!"
            pending={isSending}
            pendingLabel={
              uploadedCount < photos.length ? `uploading ${uploadedCount} of ${photos.length}` : "starting"
            }
            onClick={send}
          >
            {error ? "try again" : `read ${count}`}
          </PillButton>
        </div>
      ) : null}

      <UploadFailedDialog
        open={unusable !== null}
        errorCode={unusable ?? "too_large"}
        onClose={() => setUnusable(null)}
        onRetry={() => {
          setUnusable(null);
          inputRef.current?.click();
        }}
      />

      <PhotoLibraryPermissionDialog
        open={isAskingForLibrary}
        onNotNow={() => setIsAskingForLibrary(false)}
        onAllow={() => {
          rememberLibraryPermission();
          setIsAskingForLibrary(false);
          inputRef.current?.click();
        }}
      />
    </PageFrame>
  );
}

function hasLibraryPermission(): boolean {
  try {
    return window.localStorage.getItem(PERMISSION_FLAG) === "1";
  } catch {
    return false;
  }
}

function rememberLibraryPermission() {
  try {
    window.localStorage.setItem(PERMISSION_FLAG, "1");
  } catch {
    // Without storage, the question is asked again next time.
  }
}
