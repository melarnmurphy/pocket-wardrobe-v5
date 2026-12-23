"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { FieldError, HairlineListRow, PillButton } from "@/components/garderobe";

export type FailedPhoto = {
  id: string;
  file_name: string;
  error_message: string | null;
  preview_url: string | null;
};

/** Photos that could not be read, each of which can be tried again or left out. */
export function FailedPhotos({ batchId, photos }: { batchId: string; photos: FailedPhoto[] }) {
  if (!photos.length) return null;

  return (
    <section aria-label="photos to try again" className="border-t border-line-section">
      {photos.map((photo, index) => (
        <FailedPhotoRow key={photo.id} batchId={batchId} photo={photo} last={index === photos.length - 1} />
      ))}
    </section>
  );
}

function FailedPhotoRow({ batchId, photo, last }: { batchId: string; photo: FailedPhoto; last: boolean }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [running, setRunning] = useState<"retry" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const send = (action: "retry" | "remove") =>
    startTransition(async () => {
      setRunning(action);
      setError(null);
      try {
        const response = await fetch(`/api/pipeline/batch/${batchId}/retry`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ itemId: photo.id, action })
        });
        if (!response.ok) throw new Error();
        router.refresh();
      } catch {
        setError(action === "retry" ? "This photo was not sent again. Try once more." : "This photo was not removed. Try once more.");
      }
    });

  const button = { type: "button", size: "compact", variant: "secondary", fullWidth: false } as const;

  return (
    <HairlineListRow
      last={last}
      leading={
        <span className="relative block aspect-[.78] overflow-hidden rounded-tile bg-paper">
          {photo.preview_url ? (
            <Image src={photo.preview_url} alt="" fill unoptimized sizes="52px" className="object-cover" />
          ) : null}
        </span>
      }
      title={<span className="break-all">{photo.file_name}</span>}
      meta={error ? <FieldError>{error}</FieldError> : (photo.error_message ?? "We could not read this photo.")}
      trailing={
        <div className="flex flex-col gap-s8 sm:flex-row">
          <PillButton
            {...button}
            pending={isPending && running === "retry"}
            disabled={isPending && running === "remove"}
            onClick={() => send("retry")}
          >
            try again
          </PillButton>
          <PillButton
            {...button}
            pending={isPending && running === "remove"}
            disabled={isPending && running === "retry"}
            onClick={() => send("remove")}
          >
            leave out
          </PillButton>
        </div>
      }
    />
  );
}
