"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { FieldError, PillButton, TextArea } from "@/components/garderobe";
import { FileField } from "@/components/wardrobe/file-field";
import type { WardrobeAction } from "@/components/wardrobe/types";
import { submitTo, useWardrobeAction } from "@/components/wardrobe/use-wardrobe-action";

/** Reads one receipt, and then shows what was found on it. */
export function ReceiptForm({ action }: { action: WardrobeAction }) {
  const router = useRouter();
  const { dispatch, isPending, error } = useWardrobeAction(action, (result) => {
    if (result.status === "success") router.push((result.nextPath ?? "/wardrobe/review") as Route);
  });

  return (
    <form onSubmit={submitTo(dispatch)} className="flex flex-col gap-s20">
      <FileField
        label="receipt"
        name="receipt"
        accept=".pdf,image/*"
        photoUse="receipt"
        prompt="choose a PDF or a photo"
        hint="A photo of any size, or a PDF up to 4MB."
        required
        withSize
      />
      <TextArea
        label="receipt text"
        name="receipt_text"
        rows={3}
        hint="Pasted text gives the best result when a photo is hard to read."
        optional
      />
      {error ? <FieldError>{error}</FieldError> : null}
      <PillButton type="submit" size="compact" fullWidth={false} className="self-start" pending={isPending} pendingLabel="reading">
        read this receipt
      </PillButton>
    </form>
  );
}
